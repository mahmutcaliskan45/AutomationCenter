import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { createOperationsRepo, type OperationsRepo } from '../repositories/operationsRepo'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

describe('operationsRepo', () => {
  let handle: DbHandle
  let repo: OperationsRepo

  beforeEach(() => {
    handle = createDb(':memory:')
    repo = createOperationsRepo(handle.db)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    handle.close()
  })

  it('create uuid kimlik üretir; alanlar listByRun ile aynen okunur', () => {
    const firstId = repo.create({
      runId: 'run-1',
      opType: 'move',
      sourcePath: 'C:\\Users\\ornek\\a.txt',
      targetPath: 'C:\\Users\\ornek\\hedef\\a.txt',
      status: 'success',
      undoToken: 'token-1',
      undoPayloadJson: JSON.stringify({ from: 'a', to: 'b' }),
      message: 'taşındı'
    })
    const secondId = repo.create({
      runId: 'run-1',
      opType: 'copy',
      sourcePath: 'C:\\Users\\ornek\\c.txt',
      targetPath: 'C:\\Users\\ornek\\hedef\\c.txt',
      status: 'failed',
      message: 'hata'
    })
    repo.create({ runId: 'run-2', opType: 'rename', status: 'success' })

    expect(firstId).toMatch(UUID_V4)
    expect(secondId).toMatch(UUID_V4)
    expect(firstId).not.toBe(secondId)

    const rows = repo.listByRun('run-1')
    expect(rows).toHaveLength(2)
    expect(rows.every((row) => row.runId === 'run-1')).toBe(true)
    expect(rows.find((row) => row.id === firstId)).toMatchObject({
      opType: 'move',
      sourcePath: 'C:\\Users\\ornek\\a.txt',
      targetPath: 'C:\\Users\\ornek\\hedef\\a.txt',
      status: 'success',
      undoToken: 'token-1',
      undoPayloadJson: '{"from":"a","to":"b"}',
      message: 'taşındı'
    })
    expect(rows.find((row) => row.id === secondId)).toMatchObject({
      opType: 'copy',
      status: 'failed',
      undoToken: null,
      undoPayloadJson: null,
      message: 'hata'
    })
    expect(typeof rows[0].createdAt).toBe('number')
    expect(repo.listByRun('run-2')).toHaveLength(1)
    expect(repo.listByRun('olmayan-run')).toEqual([])
  })

  it('updateStatus durumu ve isteğe bağlı mesajı günceller', () => {
    const id = repo.create({ runId: 'r', opType: 'move', status: 'planned' })
    const read = (): ReturnType<OperationsRepo['listByRun']>[number] =>
      repo.listByRun('r').find((row) => row.id === id) as ReturnType<
        OperationsRepo['listByRun']
      >[number]

    expect(read().status).toBe('planned')

    repo.updateStatus(id, 'running')
    expect(read()).toMatchObject({ status: 'running', message: null })

    repo.updateStatus(id, 'failed', 'disk dolu')
    expect(read()).toMatchObject({ status: 'failed', message: 'disk dolu' })

    // Mesaj verilmezse mevcut mesaj korunur.
    repo.updateStatus(id, 'success')
    expect(read()).toMatchObject({ status: 'success', message: 'disk dolu' })
  })

  it('undo durumunu ve undone_at alanını kaydeder; kaydı kimlikle döndürür', () => {
    const id = repo.create({
      opType: 'move',
      undoToken: 'token',
      undoPayloadJson: '{"from":"a","to":"b"}'
    })
    expect(repo.getById(id)).toMatchObject({ undoStatus: 'available', undoneAt: null })
    repo.markUndone(id, 1234)
    expect(repo.getById(id)).toMatchObject({ undoStatus: 'undone', undoneAt: 1234 })
    repo.markUndoFailed(id)
    expect(repo.getById(id)).toMatchObject({ undoStatus: 'failed', undoneAt: 1234 })
    expect(repo.getById('missing')).toBeNull()
  })

  it('filtreli operasyon listesi tür, durum, run, tarih ve undo durumunu uygular', () => {
    let clock = 100
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    repo.create({ runId: 'run-1', opType: 'move', status: 'success', undoToken: 'move-token' })
    clock = 200
    const undoneId = repo.create({
      runId: 'run-1',
      opType: 'copy',
      status: 'success',
      undoToken: 'copy-token'
    })
    repo.markUndone(undoneId, clock)
    clock = 300
    repo.create({ runId: 'run-2', opType: 'move', status: 'failed' })

    expect(
      repo.listOperationsFiltered({
        runId: 'run-1',
        opType: 'move',
        status: 'success',
        hasUndo: true,
        fromTimestamp: 100,
        toTimestamp: 200
      })
    ).toMatchObject({
      operations: [{ opType: 'move', undoStatus: 'available' }],
      total: 1
    })
    expect(repo.listOperationsFiltered({ hasUndo: false }).total).toBe(2)
  })

  it('listRecent yeni kayıtları önce döndürür ve limiti uygular', () => {
    let clock = 1000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)

    const first = repo.create({ opType: 'move', status: 'success' })
    clock = 2000
    const second = repo.create({ opType: 'copy', status: 'success' })
    clock = 3000
    const third = repo.create({ opType: 'rename', status: 'success' })

    const recent = repo.listRecent(2)
    expect(recent.map((row) => row.id)).toEqual([third, second])

    expect(repo.listRecent().map((row) => row.id)).toEqual([third, second, first])
    // 0 veya negatif limit 1'e çekilir.
    expect(repo.listRecent(0).map((row) => row.id)).toEqual([third])
  })
})
