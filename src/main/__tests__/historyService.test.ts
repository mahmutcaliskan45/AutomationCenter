import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutomationDefinition, RunResult } from '../../shared/schemas/automation'
import { createDb, type DbHandle } from '../db/client'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createTrashService } from '../infra/trash'
import type { UndoOpType, UndoPayload } from '../infra/undoManager'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createSettingsRepo } from '../repositories/settingsRepo'
import { createHistoryService } from '../services/historyService'

const runResult: RunResult = {
  runId: 'new-run',
  status: 'success',
  startedAt: 100,
  finishedAt: 200,
  steps: [],
  summary: { total: 0, succeeded: 0, failed: 0, skipped: 0 }
}
const definition: AutomationDefinition = {
  id: 'auto-1',
  name: 'Test automation',
  variables: { from: 'default', runId: 'stale-definition' },
  steps: [{ id: 'wait-1', type: 'wait', params: { milliseconds: 0 } }]
}

describe('historyService', () => {
  let root: string
  let workDir: string
  let trashDir: string
  let handle: DbHandle
  let runRepo: ReturnType<typeof createRunRepo>
  let operationsRepo: ReturnType<typeof createOperationsRepo>
  let automationRepo: ReturnType<typeof createAutomationRepo>
  let trash: ReturnType<typeof createTrashService>

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-history-'))
    workDir = join(root, 'work')
    trashDir = join(root, 'trash')
    mkdirSync(workDir, { recursive: true })
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
    handle = createDb(':memory:')
    runRepo = createRunRepo(handle.db)
    operationsRepo = createOperationsRepo(handle.db)
    automationRepo = createAutomationRepo(handle.db)
    trash = createTrashService({ trashDir })
  })

  afterEach(() => {
    handle.close()
    resetPathGuard()
    rmSync(root, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  function makeService(
    options: {
      runAutomation?: (
        definition: AutomationDefinition | string,
        variables?: Record<string, string>
      ) => Promise<RunResult>
      applyUndo?: (opType: UndoOpType, payload: UndoPayload) => Promise<void>
    } = {}
  ): ReturnType<typeof createHistoryService> {
    return createHistoryService({
      runRepo,
      operationsRepo,
      automationRepo,
      automationEngine: { runAutomation: options.runAutomation ?? (async () => runResult) },
      trash,
      settingsRepo: createSettingsRepo(handle.db),
      ...(options.applyUndo ? { applyUndo: options.applyUndo } : {})
    })
  }

  function createRun(
    id: string,
    values: {
      automationId?: string
      startedAt?: number
      status?: 'running' | 'success' | 'failed'
    } = {}
  ): void {
    runRepo.createRun({
      id,
      automationId: values.automationId ?? 'auto-1',
      automationName: 'Test automation',
      variables: { from: 'stored', keep: 'yes' },
      startedAt: values.startedAt ?? 100,
      status: values.status ?? 'success'
    })
  }

  function createUndoableOperation(
    opType: string,
    payload: Record<string, string>,
    runId: string | null = null
  ): string {
    return operationsRepo.create({
      runId,
      opType,
      undoToken: `token-${Math.random()}`,
      undoPayloadJson: JSON.stringify(payload),
      status: 'success'
    })
  }

  it('listRuns filtrelerini durum, otomasyon ve tarih aralığına uygular', () => {
    createRun('a', { automationId: 'auto-1', startedAt: 10, status: 'success' })
    createRun('b', { automationId: 'auto-2', startedAt: 20, status: 'failed' })
    createRun('c', { automationId: 'auto-1', startedAt: 30, status: 'success' })

    const result = makeService().listRuns({
      status: 'success',
      automationId: 'auto-1',
      fromTimestamp: 15,
      toTimestamp: 35
    })
    expect(result).toMatchObject({ total: 1, runs: [{ id: 'c' }] })
  })

  it('getRunDetail çalıştırma, sıralı adımlar ve ilişkili operasyonları döndürür', () => {
    createRun('detail')
    runRepo.addStep({
      runId: 'detail',
      stepIndex: 1,
      stepType: 'wait',
      status: 'success',
      message: 'second'
    })
    runRepo.addStep({
      runId: 'detail',
      stepIndex: 0,
      stepType: 'scanFolder',
      status: 'failed',
      message: 'first'
    })
    const operationId = createUndoableOperation('move', { from: 'a', to: 'b' }, 'detail')
    createUndoableOperation('copy', { sourcePath: 'c', targetPath: 'd' }, 'other')

    expect(makeService().getRunDetail('detail')).toMatchObject({
      run: { id: 'detail' },
      steps: [{ stepIndex: 0 }, { stepIndex: 1 }],
      operations: [{ id: operationId, runId: 'detail' }]
    })
    expect(makeService().getRunDetail('missing')).toBeUndefined()
  })

  it('rerun kayıtlı otomasyonu başlatır; orijinal değişkenleri korur ve override değerlerini üstüne yazar', async () => {
    automationRepo.create(definition)
    runRepo.createRun({
      id: 'source',
      automationId: 'auto-1',
      automationName: 'Test automation',
      variables: { from: 'stored', keep: 'yes', runId: 'stale-run', date: '1999-01-01' },
      startedAt: 100,
      status: 'success'
    })
    const engine = vi.fn(async () => runResult)
    const result = await makeService({ runAutomation: engine }).rerun('source', {
      overrideVariables: {
        from: 'override',
        extra: 'new',
        runId: 'stale-override',
        date: '1999-01-01'
      }
    })

    expect(result.runId).toBe('new-run')
    expect(engine).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'auto-1', variables: { from: 'default' } }),
      {
        from: 'override',
        keep: 'yes',
        extra: 'new'
      }
    )
  })

  it('rerun ilerleme callbackini askUser gibi adımlar için enginee iletir', async () => {
    automationRepo.create(definition)
    createRun('source')
    const engine = vi.fn(async () => runResult)
    const onProgress = vi.fn()

    await makeService({ runAutomation: engine }).rerun('source', { onProgress })

    expect(engine).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'auto-1', variables: { from: 'default' } }),
      expect.any(Object),
      { onProgress }
    )
  })

  it('rerun silinmiş otomasyon için anlaşılır hata verir', async () => {
    automationRepo.create(definition)
    createRun('source')
    automationRepo.delete('auto-1')
    await expect(makeService().rerun('source')).rejects.toThrow(/Otomasyon silinmiş/)
  })

  it('undoOperation move işlemini geri taşır ve ikinci denemeyi reddeder', async () => {
    const source = join(workDir, 'source.txt')
    const target = join(workDir, 'target.txt')
    writeFileSync(source, 'move me')
    renameSync(source, target)
    const id = createUndoableOperation('move', { from: source, to: target })
    const service = makeService()

    expect((await service.undoOperation(id)).undoStatus).toBe('undone')
    expect(readFileSync(source, 'utf8')).toBe('move me')
    expect(existsSync(target)).toBe(false)
    await expect(service.undoOperation(id)).rejects.toThrow(/daha önce geri alındı/)
  })

  it('undoOperation rename, copy, delete ve PDF çıktısını geri alır', async () => {
    const original = join(workDir, 'old-name.txt')
    const renamed = join(workDir, 'new-name.txt')
    writeFileSync(renamed, 'renamed')
    const renameId = createUndoableOperation('rename', { oldPath: original, newPath: renamed })
    await makeService().undoOperation(renameId)
    expect(readFileSync(original, 'utf8')).toBe('renamed')

    const source = join(workDir, 'copy-source.txt')
    const copy = join(workDir, 'copy-target.txt')
    writeFileSync(source, 'source')
    copyFileSync(source, copy)
    const copyId = createUndoableOperation('copy', { sourcePath: source, targetPath: copy })
    await makeService().undoOperation(copyId)
    expect(existsSync(copy)).toBe(false)
    expect(existsSync(source)).toBe(true)

    const toDelete = join(workDir, 'deleted.txt')
    writeFileSync(toDelete, 'trash me')
    const trashed = trash.moveToTrash(toDelete, 'delete-op')
    const deleteId = createUndoableOperation('delete', {
      trashPath: trashed.trashPath,
      originalPath: toDelete
    })
    await makeService().undoOperation(deleteId)
    expect(readFileSync(toDelete, 'utf8')).toBe('trash me')

    const pdfOutput = join(workDir, 'generated.pdf')
    writeFileSync(pdfOutput, 'pdf bytes')
    const pdfId = createUndoableOperation('pdf_merge', { createdPath: pdfOutput })
    await makeService().undoOperation(pdfId)
    expect(existsSync(pdfOutput)).toBe(false)
  })

  it('undoOperation token yoksa hata verir; çakışma undo durumunu failed yapar', async () => {
    const noUndoId = operationsRepo.create({ opType: 'move', status: 'success' })
    await expect(makeService().undoOperation(noUndoId)).rejects.toThrow(/geri alma bilgisi yok/)

    const source = join(workDir, 'occupied.txt')
    const target = join(workDir, 'moved.txt')
    writeFileSync(source, 'source still exists')
    writeFileSync(target, 'target exists')
    const id = createUndoableOperation('move', { from: source, to: target })
    await expect(makeService().undoOperation(id)).rejects.toThrow(/zaten mevcut/)
    expect(operationsRepo.getById(id)).toMatchObject({ undoStatus: 'failed', undoneAt: null })
  })

  it('undoRun operasyonları ters sırada dener ve kısmi başarıyı ayrı raporlar', async () => {
    createRun('undo-run')
    let clock = 100
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    const first = createUndoableOperation('move', { from: 'a', to: 'b' }, 'undo-run')
    clock = 200
    const second = createUndoableOperation('copy', { sourcePath: 'c', targetPath: 'd' }, 'undo-run')
    const applyUndo = vi.fn(async (_type: UndoOpType, payload: UndoPayload) => {
      if ('sourcePath' in payload) throw new Error('test failure')
    })

    const results = await makeService({ applyUndo }).undoRun('undo-run')
    expect(applyUndo.mock.calls[0]?.[1]).toEqual({ sourcePath: 'c', targetPath: 'd' })
    expect(applyUndo.mock.calls[1]?.[1]).toEqual({ from: 'a', to: 'b' })
    expect(results).toEqual([
      { operationId: second, status: 'failed', error: 'test failure' },
      { operationId: first, status: 'undone' }
    ])
  })

  it('trash sidecar meta ile listelenir, geri yüklenir, seçili temizlenir ve retention ile purge edilir', () => {
    const restorePath = join(workDir, 'restore.txt')
    writeFileSync(restorePath, 'restore')
    const restoreItem = trash.moveToTrash(restorePath, 'restore-op')

    const purgePath = join(workDir, 'purge.txt')
    writeFileSync(purgePath, 'purge')
    const purgeItem = trash.moveToTrash(purgePath, 'purge-op')

    const oldPath = join(workDir, 'old.txt')
    writeFileSync(oldPath, 'old')
    const oldItem = trash.moveToTrash(oldPath, 'old-op')
    const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
    utimesSync(oldItem.trashPath, oldDate, oldDate)

    const service = makeService()
    expect(service.listTrash()).toHaveLength(3)
    expect(
      service.listTrash().find((item) => item.fileName === 'restore-op__restore.txt')
    ).toMatchObject({
      originalPath: restorePath,
      size: 7
    })
    expect(service.restoreTrashItem('restore-op__restore.txt')).toEqual({
      restoredPath: restorePath
    })
    expect(existsSync(restorePath)).toBe(true)

    service.purgeTrashItem('purge-op__purge.txt')
    expect(existsSync(purgeItem.trashPath)).toBe(false)
    createSettingsRepo(handle.db).set('trashRetentionDays', 5)
    expect(service.purgeExpired()).toBe(1)
    expect(existsSync(oldItem.trashPath)).toBe(false)
    expect(existsSync(restoreItem.trashPath)).toBe(false)
  })
})
