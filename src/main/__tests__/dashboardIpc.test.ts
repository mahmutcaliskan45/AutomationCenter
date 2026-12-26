import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IPC } from '../../shared/ipc'
import { createDb, type DbHandle } from '../db/client'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createRunRepo } from '../repositories/runRepo'

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  getDb: vi.fn(),
  userData: ''
}))

vi.mock('electron', () => ({
  ipcMain: { handle: mocks.handle },
  app: { isPackaged: false, getPath: () => mocks.userData }
}))
vi.mock('../db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/client')>()
  return { ...actual, getDb: mocks.getDb }
})

type Handler = (...args: unknown[]) => Promise<{ ok: boolean; data?: unknown; error?: string }>

describe('dashboard ipc — dashboard:get-overview', () => {
  let root: string
  let handle: DbHandle
  let handler: Handler

  beforeEach(async () => {
    mocks.handle.mockReset()
    vi.resetModules()
    root = mkdtempSync(join(tmpdir(), 'ac-dashboard-ipc-'))
    mocks.userData = root
    handle = createDb(':memory:')
    mocks.getDb.mockReturnValue(handle.db)

    const ipcModule = await import('../ipc/dashboard.ipc')
    ipcModule.registerDashboardIpc()
    const call = mocks.handle.mock.calls.find((entry) => entry[0] === IPC.dashboardGetOverview)
    if (!call) throw new Error('dashboard:get-overview handler kayıtlı değil')
    handler = call[1] as Handler
  })

  afterEach(() => {
    vi.restoreAllMocks()
    handle.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('tek kanalı kaydeder ve boş veritabanında { ok: true, data } döner', async () => {
    expect(IPC.dashboardGetOverview).toBe('dashboard:get-overview')
    expect(mocks.handle).toHaveBeenCalledTimes(1)
    expect(mocks.handle.mock.calls[0][0]).toBe('dashboard:get-overview')

    const result = await handler({})

    expect(result.ok).toBe(true)
    const data = result.data as {
      stats: Record<string, unknown>
      topAutomations: unknown[]
      frequentProfiles: unknown[]
      recentRuns: unknown[]
      trashSummary: Record<string, unknown>
      generatedAt: number
    }
    expect(data.stats).toEqual({
      automationCount: 0,
      profileCount: 0,
      runsLast7Days: 0,
      runsLast30Days: 0,
      successRate30Days: null,
      trashCount: 0,
      trashSizeBytes: 0,
      undoAvailableCount: 0
    })
    expect(data.topAutomations).toEqual([])
    expect(data.frequentProfiles).toEqual([])
    expect(data.recentRuns).toEqual([])
    expect(data.trashSummary).toEqual({ count: 0, sizeBytes: 0 })
    expect(typeof data.generatedAt).toBe('number')
  })

  it('gerçek repolarla otomasyon ve çalıştırma özetini döner', async () => {
    createAutomationRepo(handle.db).create({
      id: 'auto-1',
      name: 'IPC Otomasyonu',
      steps: [{ id: 'w1', type: 'wait', params: { milliseconds: 0 } }]
    })
    const runRepo = createRunRepo(handle.db)
    const startedAt = Date.now() - 1000
    runRepo.createRun({
      id: 'run-1',
      automationId: 'auto-1',
      automationName: 'IPC Otomasyonu',
      startedAt
    })
    runRepo.addStep({ runId: 'run-1', stepIndex: 0, stepType: 'wait', status: 'success' })
    runRepo.finishRun('run-1', 'success', startedAt + 1000)

    const result = await handler({})
    const data = result.data as {
      stats: { automationCount: number; runsLast7Days: number; runsLast30Days: number }
      topAutomations: Array<{ automationId: string; runCount: number; lastStatus: string }>
      recentRuns: Array<{ id: string; stepCount: number; durationMs: number }>
    }

    expect(result.ok).toBe(true)
    expect(data.stats.automationCount).toBe(1)
    expect(data.stats.runsLast7Days).toBe(1)
    expect(data.stats.runsLast30Days).toBe(1)
    expect(data.topAutomations).toEqual([
      expect.objectContaining({ automationId: 'auto-1', runCount: 1, lastStatus: 'success' })
    ])
    expect(data.recentRuns).toEqual([
      expect.objectContaining({ id: 'run-1', stepCount: 1, durationMs: 1000 })
    ])
  })

  it('çöp klasöründeki öğeleri trashSummary içinde yansıtır', async () => {
    const trashDir = join(root, 'trash')
    mkdirSync(trashDir, { recursive: true })
    const trashFile = join(trashDir, 'op-1__cop.txt')
    writeFileSync(trashFile, Buffer.alloc(512, 1))
    const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000
    utimesSync(trashFile, threeDaysAgo / 1000, threeDaysAgo / 1000)

    const result = await handler({})
    const data = result.data as {
      stats: { trashCount: number; trashSizeBytes: number }
      trashSummary: { count: number; sizeBytes: number; oldestAt?: number }
    }

    expect(result.ok).toBe(true)
    expect(data.trashSummary).toEqual({
      count: 1,
      sizeBytes: 512,
      oldestAt: expect.any(Number)
    })
    expect(data.stats.trashCount).toBe(1)
    expect(data.stats.trashSizeBytes).toBe(512)
  })

  it('servis hata fırlatırsa { ok: false, error } döner', async () => {
    // Bağlantı kapatılınca repo sorguları hata fırlatır; IPC bunu sarmalamalıdır.
    handle.close()

    const result = await handler({})

    expect(result.ok).toBe(false)
    expect(typeof result.error).toBe('string')
    expect(result.error && result.error.length > 0).toBe(true)
  })
})
