import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { basename, dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type {
  AutomationDefinition,
  AutomationStep,
  RunResult,
  StepType
} from '../../shared/schemas/automation'
import { createDb, type DbHandle } from '../db/client'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createAutomationEngine, type AutomationEngine } from '../services/automationEngine'
import { createFileService } from '../services/fileService'

const step = (
  id: string,
  type: StepType,
  params: Record<string, unknown>,
  onError?: 'stop' | 'skip'
): AutomationStep => ({ id, type, params, ...(onError ? { onError } : {}) }) as AutomationStep

describe('automation engine', () => {
  let root: string
  let sourceDir: string
  let targetDir: string
  let handle: DbHandle
  let engine: AutomationEngine
  let operations: ReturnType<typeof createOperationsRepo>
  let runs: ReturnType<typeof createRunRepo>

  function writeSource(name = 'a.txt', content = 'content'): string {
    const path = join(sourceDir, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
    return path
  }
  function automation(
    name: string,
    steps: AutomationDefinition['steps'],
    variables: Record<string, string> = {}
  ): AutomationDefinition {
    return { name, variables: { sourceDir, targetDir, ...variables }, steps }
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-automation-'))
    sourceDir = join(root, 'source')
    targetDir = join(root, 'target')
    mkdirSync(sourceDir, { recursive: true })
    mkdirSync(targetDir, { recursive: true })
    configurePathGuard({ homeDir: join(root, 'test-home'), allowedRoots: [root] })
    handle = createDb(':memory:')
    const automationRepo = createAutomationRepo(handle.db)
    operations = createOperationsRepo(handle.db)
    runs = createRunRepo(handle.db)
    const fileService = createFileService({ operationsRepo: operations })
    engine = createAutomationEngine({
      automationRepo,
      runRepo: runs,
      operationsRepo: operations,
      fileService,
      createFileServiceForRun: (repo) => createFileService({ operationsRepo: repo })
    })
  })
  afterEach(() => {
    resetPathGuard()
    handle.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('scanFolder → moveFile sıralı zincirinde dosyayı taşır ve run/step/operation kayıtlarını ilişkilendirir', async () => {
    const source = writeSource()
    const def = automation('Move chain', [
      step('scan', 'scanFolder', { dir: '${sourceDir}' }),
      step('move', 'moveFile', { targetDir: '${targetDir}' })
    ])
    const result = await engine.runAutomation(def)
    expect(result.status).toBe('success')
    expect(result.steps.map((item) => item.status)).toEqual(['success', 'success'])
    expect(existsSync(source)).toBe(false)
    expect(readFileSync(join(targetDir, 'a.txt'), 'utf8')).toBe('content')
    expect(runs.getRun(result.runId)).toMatchObject({
      status: 'success',
      automationName: 'Move chain'
    })
    expect(runs.getRunSteps(result.runId)).toHaveLength(2)
    expect(operations.listByRun(result.runId)).toMatchObject([
      { runId: result.runId, opType: 'move', status: 'success' }
    ])
    expect((result.steps[0].details as { count: number }).count).toBe(1)
  })

  it('copyFile, createFolder ve sayaçlı renameFile adımlarını çalıştırır', async () => {
    const source = writeSource('report.pdf', 'pdf')
    const def = automation('Mixed operations', [
      step('folder', 'createFolder', { path: '${targetDir}/created' }),
      step('scan', 'scanFolder', { dir: '${sourceDir}' }),
      step('copy', 'copyFile', { targetDir: '${targetDir}/created' }),
      step('rename', 'renameFile', { pattern: 'renamed_{n}' })
    ])
    const result = await engine.runAutomation(def)
    expect(result.status).toBe('success')
    expect(existsSync(join(targetDir, 'created', 'report.pdf'))).toBe(true)
    expect(existsSync(join(sourceDir, 'renamed_001.pdf'))).toBe(true)
    expect(existsSync(source)).toBe(false)
    expect(
      operations
        .listByRun(result.runId)
        .map((row) => row.opType)
        .sort()
    ).toEqual(['copy', 'createFolder', 'rename'])
  })

  it('dry-run plan üretir ancak dosya sistemine ve kalıcı run/operation tablolarına yazmaz', async () => {
    writeSource()
    const newFolder = join(root, 'new-destination')
    const def = automation(
      'Preview',
      [
        step('scan', 'scanFolder', { dir: '${sourceDir}' }),
        step('copy', 'copyFile', { targetDir: '${newFolder}' })
      ],
      { newFolder }
    )
    const preview = await engine.previewAutomation(def)
    expect(preview.planned).toMatchObject([
      { opType: 'copy', targetPath: join(newFolder, 'a.txt') }
    ])
    expect(preview.warnings.length).toBeGreaterThan(0)
    expect(existsSync(newFolder)).toBe(false)
    expect(runs.listRuns()).toEqual([])
    expect(operations.listRecent()).toEqual([])
  })

  it('değişkenleri scan ve dosya bağlamı boyunca interpolasyon için kullanır', async () => {
    writeSource('photo.png')
    const def = automation(
      'Variables',
      [
        step('scan', 'scanFolder', { dir: '${sourceDir}' }),
        step('copy', 'copyFile', { targetDir: '${targetDir}/${fileExt}' })
      ],
      { targetDir: join(root, 'dest'), dateValue: '${date}' }
    )
    const result = await engine.runAutomation(def)
    expect(result.status).toBe('success')
    expect(existsSync(join(root, 'dest', 'png', 'photo.png'))).toBe(true)
    expect(result.startedAt).toBeLessThanOrEqual(result.finishedAt ?? 0)
  })

  it('onError stop ilk hatada durur; skip hatalı adımı kaydedip devam eder', async () => {
    const invalidFolder = join(root, 'missing-parent', 'child')
    const laterFolder = join(root, 'later')
    const stopped = await engine.runAutomation(
      automation('Stop', [
        step('bad', 'createFolder', { path: invalidFolder }),
        step('later', 'createFolder', { path: laterFolder })
      ])
    )
    expect(stopped.status).toBe('failed')
    expect(stopped.steps).toHaveLength(1)
    expect(existsSync(laterFolder)).toBe(false)

    const skipped = await engine.runAutomation(
      automation('Skip', [
        step('bad', 'createFolder', { path: invalidFolder }, 'skip'),
        step('later', 'createFolder', { path: laterFolder })
      ])
    )
    expect(skipped.status).toBe('success')
    expect(skipped.summary).toMatchObject({ total: 2, skipped: 1, succeeded: 1, failed: 0 })
    expect(existsSync(laterFolder)).toBe(true)
  })

  it('pathGuard dışı hedefi reddeder ve skip politikasında sonraki adımı sürdürür', async () => {
    writeSource()
    const outsidePath = join(root, '..', `${basename(root)}-not-allowed-target`)
    const result = await engine.runAutomation(
      automation('Guard', [
        step('scan', 'scanFolder', { dir: '${sourceDir}' }),
        step('bad', 'moveFile', { targetDir: outsidePath }, 'skip'),
        step('good', 'createFolder', { path: join(root, 'allowed') })
      ])
    )
    expect(result.status).toBe('success')
    expect(result.summary.skipped).toBe(1)
    expect(existsSync(join(root, 'allowed'))).toBe(true)
    expect(existsSync(outsidePath)).toBe(false)
  })

  it('çakışma politikalarında skip, rename ve overwrite sonuçlarını uygular', async () => {
    writeSource('same.txt', 'new')
    writeFileSync(join(targetDir, 'same.txt'), 'old')
    const runCopy = (overwrite: 'skip' | 'rename' | 'overwrite'): Promise<RunResult> =>
      engine.runAutomation(
        automation(overwrite, [
          step('scan', 'scanFolder', { dir: '${sourceDir}' }),
          step('copy', 'copyFile', { targetDir: '${targetDir}', overwrite })
        ])
      )
    const skipped = await runCopy('skip')
    expect(skipped.summary.skipped).toBe(1)
    expect(readFileSync(join(targetDir, 'same.txt'), 'utf8')).toBe('old')
    const renamed = await runCopy('rename')
    expect(existsSync(join(targetDir, 'same (1).txt'))).toBe(true)
    expect(renamed.status).toBe('success')
    const overwritten = await runCopy('overwrite')
    expect(readFileSync(join(targetDir, 'same.txt'), 'utf8')).toBe('new')
    expect(overwritten.status).toBe('success')
  })

  it('aktif run iptal edilince sonraki adımlar çalıştırılmaz', async () => {
    const laterPath = join(root, 'must-not-exist')
    let cancelled = false
    const result = await engine.runAutomation(
      automation('Cancel', [
        step('first', 'createFolder', { path: join(root, 'first') }),
        step('later', 'createFolder', { path: laterPath })
      ]),
      {},
      {
        onProgress: (event) => {
          if (event.event === 'step:started' && !cancelled) {
            cancelled = engine.cancelRun(event.runId)
          }
        }
      }
    )
    expect(cancelled).toBe(true)
    expect(result.status).toBe('cancelled')
    expect(result.steps).toHaveLength(1)
    expect(existsSync(laterPath)).toBe(false)
    expect(engine.cancelRun(result.runId)).toBe(false)
  })

  it('dry-run createFolder ve yeniden adlandırma planlarını birleştirir', async () => {
    writeSource('draft.txt')
    const folderPath = join(root, 'preview-folder')
    const preview = await engine.previewAutomation(
      automation('Plan both', [
        step('folder', 'createFolder', { path: folderPath }),
        step('scan', 'scanFolder', { dir: '${sourceDir}' }),
        step('rename', 'renameFile', { pattern: 'ready_{n}' })
      ])
    )
    expect(preview.planned.map((op) => op.opType)).toEqual(['createFolder', 'rename'])
    expect(existsSync(folderPath)).toBe(false)
    expect(existsSync(join(sourceDir, 'draft.txt'))).toBe(true)
  })

  it('sabit rename adında dosya uzantısını korur ve aynı hedefi çakışma olarak işaretler', async () => {
    writeSource('one.txt')
    writeSource('two.txt')
    const def = automation('Fixed rename', [
      step('scan', 'scanFolder', { dir: '${sourceDir}' }),
      step('rename', 'renameFile', { pattern: 'same' }, 'skip')
    ])
    const preview = await engine.previewAutomation(def)
    expect(preview.planned).toHaveLength(1)
    expect(preview.planned[0].targetPath).toBe(join(sourceDir, 'same.txt'))
    expect(preview.skipped).toHaveLength(1)
    const result = await engine.runAutomation(def)
    expect(result.summary.skipped).toBe(1)
    expect(existsSync(join(sourceDir, 'same.txt'))).toBe(true)
  })

  it('açıkça verilen kaynak yolu kullanıcı değişkeninden çözülür', async () => {
    const source = writeSource('manual.md', 'manual')
    const result = await engine.runAutomation(
      automation(
        'Explicit source',
        [step('copy', 'copyFile', { sources: ['${oneSource}'], targetDir: '${targetDir}' })],
        { oneSource: source }
      )
    )
    expect(result.status).toBe('success')
    expect(readFileSync(join(targetDir, 'manual.md'), 'utf8')).toBe('manual')
  })

  it('scanFolder uzantı filtresini sonraki adıma aktarılan listeye uygular', async () => {
    writeSource('a.txt')
    writeSource('b.pdf')
    await engine.runAutomation(
      automation('Filter', [
        step('scan', 'scanFolder', { dir: '${sourceDir}', filter: { extensions: ['txt'] } }),
        step('copy', 'copyFile', { targetDir: '${targetDir}' })
      ])
    )
    expect(existsSync(join(targetDir, 'a.txt'))).toBe(true)
    expect(existsSync(join(targetDir, 'b.pdf'))).toBe(false)
  })

  it('dry-run bilinmeyen değişkeni uyarı olarak döndürür ve literalini kaybetmez', async () => {
    const preview = await engine.previewAutomation(
      automation('Unknown var', [step('folder', 'createFolder', { path: '${missingRoot}/new' })])
    )
    expect(
      preview.warnings.some((warning) => warning.includes('Bilinmeyen değişken: missingRoot'))
    ).toBe(true)
    expect(runs.listRuns()).toEqual([])
  })

  it('önceden abort edilmiş AbortSignal ile run kaydı cancelled olarak tamamlanır', async () => {
    const controller = new AbortController()
    controller.abort()
    const result = await engine.runAutomation(
      automation('Pre-cancel', [step('folder', 'createFolder', { path: join(root, 'never') })]),
      {},
      { signal: controller.signal }
    )
    expect(result.status).toBe('cancelled')
    expect(result.steps).toEqual([])
    expect(runs.getRun(result.runId)?.status).toBe('cancelled')
  })

  it('birden çok run aynı anda bağımsız id ve sonuçlarla tamamlanır', async () => {
    const [first, second] = await Promise.all([
      engine.runAutomation(
        automation('Parallel A', [step('a', 'createFolder', { path: join(root, 'parallel-a') })])
      ),
      engine.runAutomation(
        automation('Parallel B', [step('b', 'createFolder', { path: join(root, 'parallel-b') })])
      )
    ])
    expect(first.runId).not.toBe(second.runId)
    expect(first.status).toBe('success')
    expect(second.status).toBe('success')
    expect(engine.listActiveRuns()).toEqual([])
  })

  it('boş state ile kaynak gerektiren adım failed olur', async () => {
    const result = await engine.runAutomation(
      automation('No sources', [step('copy', 'copyFile', { targetDir: '${targetDir}' })])
    )
    expect(result.status).toBe('failed')
    expect(result.steps[0].message).toContain('kaynak bulunamadı')
  })

  it('overwrite belirtilmezse çakışmada güvenli rename varsayılanını kullanır', async () => {
    writeSource('default.txt', 'new')
    writeFileSync(join(targetDir, 'default.txt'), 'old')
    const result = await engine.runAutomation(
      automation('Default policy', [
        step('scan', 'scanFolder', { dir: '${sourceDir}' }),
        step('copy', 'copyFile', { targetDir: '${targetDir}' })
      ])
    )
    expect(result.status).toBe('success')
    expect(existsSync(join(targetDir, 'default (1).txt'))).toBe(true)
    expect(readFileSync(join(targetDir, 'default.txt'), 'utf8')).toBe('old')
  })

  it('moveFile hedef klasör yoksa onu oluşturur', async () => {
    const source = writeSource('new-target.txt')
    const missingTarget = join(root, 'created-target')
    const result = await engine.runAutomation(
      automation('Create move target', [
        step('move', 'moveFile', { sources: [source], targetDir: missingTarget })
      ])
    )
    expect(result.status).toBe('success')
    expect(existsSync(join(missingTarget, 'new-target.txt'))).toBe(true)
  })

  it('ilerleme eventlerini run/step sırasıyla gönderir', async () => {
    const eventTypes: string[] = []
    await engine.runAutomation(
      automation('Events', [step('folder', 'createFolder', { path: join(root, 'events') })]),
      {},
      {
        onProgress: (event) => eventTypes.push(event.event)
      }
    )
    expect(eventTypes).toEqual(['run:started', 'step:started', 'step:finished', 'run:finished'])
  })

  it('dry-run eksik kaynakları skipped ve warnings listesinde gösterir', async () => {
    const preview = await engine.previewAutomation(
      automation('Missing source', [
        step('move', 'moveFile', {
          sources: [join(sourceDir, 'absent.txt')],
          targetDir: '${targetDir}'
        })
      ])
    )
    expect(preview.skipped).toHaveLength(1)
    expect(preview.warnings.some((warning) => warning.includes('Kaynak bulunamadı'))).toBe(true)
    expect(operations.listRecent()).toEqual([])
  })

  it('createFolder mevcut dizinde step politikasına göre skip döndürür', async () => {
    const existing = join(root, 'already-there')
    mkdirSync(existing)
    const result = await engine.runAutomation(
      automation('Existing folder', [step('folder', 'createFolder', { path: existing }, 'skip')])
    )
    expect(result.status).toBe('success')
    expect(result.summary.skipped).toBe(1)
    expect(runs.getRunSteps(result.runId)[0].status).toBe('skipped')
  })

  it('bilinmeyen automation id run kaydı oluşturmadan hata verir', async () => {
    await expect(engine.runAutomation('missing-id')).rejects.toThrow('Otomasyon bulunamadı')
    expect(runs.listRuns()).toEqual([])
  })

  it('geçersiz tanım run kaydı oluşturmadan reddedilir', async () => {
    await expect(
      engine.runAutomation({ name: '', steps: [] } as unknown as AutomationDefinition)
    ).rejects.toThrow('Geçersiz otomasyon')
    expect(runs.listRuns()).toEqual([])
  })

  it('tanımı kaydedip kimliğiyle çalıştırabilir', async () => {
    writeSource()
    const stored = engine.create(
      automation('Saved', [step('scan', 'scanFolder', { dir: '${sourceDir}' })])
    )
    expect(engine.get(stored.id!)).toEqual(stored)
    const result = await engine.runAutomation(stored.id!)
    expect(result.status).toBe('success')
    expect(runs.getRun(result.runId)?.automationId).toBe(stored.id)
  })
})
