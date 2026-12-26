import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AutomationDefinition } from '../../shared/schemas/automation'
import { createDb, type DbHandle } from '../db/client'
import { createTrashService } from '../infra/trash'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createWorkProfilesRepo } from '../repositories/workProfilesRepo'
import { createDashboardService } from '../services/dashboardService'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_800_000_000_000

const baseDefinition: AutomationDefinition = {
  name: 'Örnek',
  steps: [{ id: 'wait-1', type: 'wait', params: { milliseconds: 0 } }]
}

type RunStatusInput = 'success' | 'failed' | 'cancelled' | 'running'

describe('dashboardService', () => {
  let root: string
  let trashDir: string
  let handle: DbHandle
  let automationRepo: ReturnType<typeof createAutomationRepo>
  let workProfilesRepo: ReturnType<typeof createWorkProfilesRepo>
  let runRepo: ReturnType<typeof createRunRepo>
  let operationsRepo: ReturnType<typeof createOperationsRepo>
  let trash: ReturnType<typeof createTrashService>
  let service: ReturnType<typeof createDashboardService>

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-dashboard-'))
    trashDir = join(root, 'trash')
    handle = createDb(':memory:')
    automationRepo = createAutomationRepo(handle.db)
    workProfilesRepo = createWorkProfilesRepo(handle.db)
    runRepo = createRunRepo(handle.db)
    operationsRepo = createOperationsRepo(handle.db)
    trash = createTrashService({ trashDir, assertAllowed: () => {} })
    service = createDashboardService({
      automationRepo,
      workProfilesRepo,
      runRepo,
      operationsRepo,
      trash,
      now: () => NOW
    })
  })

  afterEach(() => {
    handle.close()
    rmSync(root, { recursive: true, force: true })
  })

  function createAutomation(id: string, name: string): void {
    automationRepo.create({ ...baseDefinition, id, name })
  }

  function seedTemplate(key: string, name: string): void {
    automationRepo.seedTemplates([
      {
        key,
        name,
        category: 'genel',
        description: 'şablon',
        definition: { ...baseDefinition, name }
      }
    ])
  }

  function addRun(input: {
    id: string
    automationId: string | null
    automationName: string
    status: RunStatusInput
    startedAt: number
    /** undefined → running için null, diğerleri için startedAt + 500 */
    finishedAt?: number | null
    steps?: number
  }): void {
    runRepo.createRun({
      id: input.id,
      automationId: input.automationId,
      automationName: input.automationName,
      status: 'running',
      startedAt: input.startedAt
    })
    for (let index = 0; index < (input.steps ?? 0); index += 1) {
      runRepo.addStep({ runId: input.id, stepIndex: index, stepType: 'wait', status: 'success' })
    }
    const finishedAt =
      input.finishedAt === undefined
        ? input.status === 'running'
          ? null
          : input.startedAt + 500
        : input.finishedAt
    if (finishedAt !== null) runRepo.finishRun(input.id, input.status, finishedAt)
  }

  function createProfile(id: string, name: string): void {
    workProfilesRepo.create({
      id,
      name,
      actions: [{ type: 'openUrl', url: 'https://example.com' }]
    })
  }

  function addLaunch(
    id: string,
    profileId: string | null,
    profileName: string,
    launchedAt: number
  ): void {
    workProfilesRepo.recordLaunch({
      id,
      profileId,
      profileName,
      launchedAt,
      status: 'success',
      missingAppsJson: null
    })
  }

  function writeTrashFile(name: string, bytes: number, mtimeMs: number): string {
    mkdirSync(trashDir, { recursive: true })
    const target = join(trashDir, name)
    writeFileSync(target, Buffer.alloc(bytes, 1))
    const seconds = mtimeMs / 1000
    utimesSync(target, seconds, seconds)
    return target
  }

  it('boş veritabanında tüm sayaçlar 0, successRate null ve listeler boştur', async () => {
    const overview = await service.getOverview()

    expect(overview.stats).toEqual({
      automationCount: 0,
      profileCount: 0,
      runsLast7Days: 0,
      runsLast30Days: 0,
      successRate30Days: null,
      trashCount: 0,
      trashSizeBytes: 0,
      undoAvailableCount: 0
    })
    expect(overview.topAutomations).toEqual([])
    expect(overview.frequentProfiles).toEqual([])
    expect(overview.recentRuns).toEqual([])
    expect(overview.trashSummary).toEqual({ count: 0, sizeBytes: 0 })
    expect('oldestAt' in overview.trashSummary).toBe(false)
    expect(overview.generatedAt).toBe(NOW)
  })

  it('2 otomasyon (biri şablon), 2 profil, 3 run, 1 çöp öğesi ve 1 geri alınabilir işlemle doğru sayıları döner', async () => {
    createAutomation('auto-a', 'Otomasyon A')
    createAutomation('auto-b', 'Otomasyon B')
    seedTemplate('tpl', 'Hazır Şablon')
    expect(automationRepo.list()).toHaveLength(3)

    createProfile('p-1', 'Profil 1')
    createProfile('p-2', 'Profil 2')

    addRun({
      id: 'run-1',
      automationId: 'auto-a',
      automationName: 'Otomasyon A',
      status: 'success',
      startedAt: NOW - 2 * DAY,
      finishedAt: NOW - 2 * DAY + 1000,
      steps: 2
    })
    addRun({
      id: 'run-2',
      automationId: 'auto-a',
      automationName: 'Otomasyon A',
      status: 'success',
      startedAt: NOW - DAY,
      finishedAt: NOW - DAY + 400,
      steps: 1
    })
    addRun({
      id: 'run-3',
      automationId: 'auto-b',
      automationName: 'Otomasyon B',
      status: 'failed',
      startedAt: NOW - 10 * DAY,
      finishedAt: NOW - 10 * DAY + 800
    })

    writeTrashFile('op-1__a.txt', 10, NOW - 5 * DAY)
    writeTrashFile('op-2__b.bin', 90, NOW - DAY)
    const trashItems = trash.listTrash()
    const expectedOldest = Math.min(...trashItems.map((item) => item.trashedAt))

    operationsRepo.create({ opType: 'move', status: 'success', undoToken: 'token-1' })
    operationsRepo.create({ opType: 'copy', status: 'success' })

    const overview = await service.getOverview()

    expect(overview.stats).toEqual({
      automationCount: 2,
      profileCount: 2,
      runsLast7Days: 2,
      runsLast30Days: 3,
      successRate30Days: 2 / 3,
      trashCount: 2,
      trashSizeBytes: 100,
      undoAvailableCount: 1
    })
    expect(overview.trashSummary).toEqual({
      count: 2,
      sizeBytes: 100,
      oldestAt: expectedOldest
    })
    expect(overview.topAutomations).toEqual([
      {
        automationId: 'auto-a',
        name: 'Otomasyon A',
        runCount: 2,
        lastRunAt: NOW - DAY,
        lastStatus: 'success'
      },
      {
        automationId: 'auto-b',
        name: 'Otomasyon B',
        runCount: 1,
        lastRunAt: NOW - 10 * DAY,
        lastStatus: 'failed'
      }
    ])
    expect(overview.recentRuns.map((run) => run.id)).toEqual(['run-2', 'run-1', 'run-3'])
    expect(overview.recentRuns[0]).toMatchObject({ durationMs: 400, stepCount: 1 })
    expect(overview.recentRuns[1]).toMatchObject({ durationMs: 1000, stepCount: 2 })
    expect(overview.recentRuns[2]).toMatchObject({ durationMs: 800, stepCount: 0 })
  })

  it('automationCount şablonları saymaz (automationRepo.list şablonları döndürürken)', async () => {
    seedTemplate('tpl-a', 'Şablon A')
    seedTemplate('tpl-b', 'Şablon B')
    expect(automationRepo.list()).toHaveLength(2)

    let overview = await service.getOverview()
    expect(overview.stats.automationCount).toBe(0)

    createAutomation('auto-user', 'Kullanıcı Otomasyonu')
    expect(automationRepo.list()).toHaveLength(3)
    overview = await service.getOverview()
    expect(overview.stats.automationCount).toBe(1)
  })

  it('topAutomations: runCount DESC, eşitlikte lastRunAt DESC; silinmiş ve kimliksiz kayıtlar hariç', async () => {
    createAutomation('auto-a', 'Otomasyon A')
    createAutomation('auto-b', 'Otomasyon B')
    createAutomation('auto-c', 'Otomasyon C')
    createAutomation('auto-del', 'Silinecek')

    // auto-a: 2 run; ad ve son durum en son çalıştırmanın snapshot'ından gelir
    addRun({
      id: 'a-1',
      automationId: 'auto-a',
      automationName: 'A (eski ad)',
      status: 'failed',
      startedAt: NOW - 5 * DAY
    })
    addRun({
      id: 'a-2',
      automationId: 'auto-a',
      automationName: 'A (yeni ad)',
      status: 'success',
      startedAt: NOW - 2 * DAY
    })
    // auto-b: 2 run, son çalıştırma auto-a'dan daha yeni → eşitlikte önce gelir
    addRun({
      id: 'b-1',
      automationId: 'auto-b',
      automationName: 'Otomasyon B',
      status: 'failed',
      startedAt: NOW - 4 * DAY
    })
    addRun({
      id: 'b-2',
      automationId: 'auto-b',
      automationName: 'Otomasyon B',
      status: 'success',
      startedAt: NOW - DAY
    })
    // auto-c: 1 run + 30 gün dışında kalan 5 run (sayılmaz)
    addRun({
      id: 'c-1',
      automationId: 'auto-c',
      automationName: 'Otomasyon C',
      status: 'cancelled',
      startedAt: NOW - 6 * DAY
    })
    for (let index = 0; index < 5; index += 1) {
      addRun({
        id: `c-old-${index}`,
        automationId: 'auto-c',
        automationName: 'Otomasyon C',
        status: 'success',
        startedAt: NOW - 31 * DAY - index
      })
    }

    // silinen otomasyonun 4 run'ı: listeye girmemeli
    addRun({
      id: 'del-1',
      automationId: 'auto-del',
      automationName: 'Silinecek',
      status: 'success',
      startedAt: NOW - DAY
    })
    addRun({
      id: 'del-2',
      automationId: 'auto-del',
      automationName: 'Silinecek',
      status: 'success',
      startedAt: NOW - DAY
    })
    addRun({
      id: 'del-3',
      automationId: 'auto-del',
      automationName: 'Silinecek',
      status: 'success',
      startedAt: NOW - DAY
    })
    addRun({
      id: 'del-4',
      automationId: 'auto-del',
      automationName: 'Silinecek',
      status: 'success',
      startedAt: NOW - 2 * DAY
    })
    expect(automationRepo.delete('auto-del')).toBe(true)

    // automationId'si null olan run'lar da listeye girmemeli
    addRun({
      id: 'orphan-1',
      automationId: null,
      automationName: 'Kimliksiz',
      status: 'success',
      startedAt: NOW - DAY
    })
    addRun({
      id: 'orphan-2',
      automationId: null,
      automationName: 'Kimliksiz',
      status: 'success',
      startedAt: NOW - DAY
    })

    const overview = await service.getOverview()

    expect(overview.topAutomations).toEqual([
      {
        automationId: 'auto-b',
        name: 'Otomasyon B',
        runCount: 2,
        lastRunAt: NOW - DAY,
        lastStatus: 'success'
      },
      {
        automationId: 'auto-a',
        name: 'A (yeni ad)',
        runCount: 2,
        lastRunAt: NOW - 2 * DAY,
        lastStatus: 'success'
      },
      {
        automationId: 'auto-c',
        name: 'Otomasyon C',
        runCount: 1,
        lastRunAt: NOW - 6 * DAY,
        lastStatus: 'cancelled'
      }
    ])
    expect(overview.topAutomations.some((item) => item.automationId === 'auto-del')).toBe(false)
    // Silinen otomasyonun run'ları (4) ve kimliksiz run'lar (2) tarih bazlı istatistiklerde
    // sayılmaya devam eder: a(2) + b(2) + c(1) + silinen(4) + kimliksiz(2) = 11.
    expect(overview.stats.runsLast30Days).toBe(11)
  })

  it('topAutomations en fazla 5 otomasyon döner', async () => {
    for (let index = 0; index < 6; index += 1) {
      const id = `auto-${index}`
      createAutomation(id, `Otomasyon ${index}`)
      addRun({
        id: `run-${index}`,
        automationId: id,
        automationName: `Otomasyon ${index}`,
        status: 'success',
        startedAt: NOW - (index + 1) * DAY
      })
    }
    const overview = await service.getOverview()
    expect(overview.topAutomations).toHaveLength(5)
    expect(overview.topAutomations.map((item) => item.automationId)).toEqual([
      'auto-0',
      'auto-1',
      'auto-2',
      'auto-3',
      'auto-4'
    ])
  })

  it('frequentProfiles: launchCount DESC, eşitlikte lastLaunchAt DESC; silinmiş ve kimliksiz kayıtlar hariç', async () => {
    createProfile('p-1', 'Profil 1')
    createProfile('p-2', 'Profil 2')
    createProfile('p-3', 'Profil 3')
    createProfile('p-del', 'Silinecek Profil')

    addLaunch('l-1', 'p-1', 'Profil 1', NOW - 3 * DAY)
    addLaunch('l-2', 'p-1', 'Profil 1', NOW - 2 * DAY)

    addLaunch('l-3', 'p-2', 'Profil 2', NOW - 5 * DAY)
    addLaunch('l-4', 'p-2', 'Profil 2 (yeni ad)', NOW - DAY)

    addLaunch('l-5', 'p-3', 'Profil 3', NOW - 4 * DAY)
    // 30 gün dışı başlatma sayılmaz
    addLaunch('l-old', 'p-3', 'Profil 3', NOW - 31 * DAY)

    // silinen profilin 3 başlatması listeye girmemeli
    addLaunch('l-del-1', 'p-del', 'Silinecek Profil', NOW - DAY)
    addLaunch('l-del-2', 'p-del', 'Silinecek Profil', NOW - DAY)
    addLaunch('l-del-3', 'p-del', 'Silinecek Profil', NOW - DAY)
    workProfilesRepo.delete('p-del')

    // profileId'si null olan kayıtlar hariç
    addLaunch('l-null-1', null, 'Kimliksiz', NOW - DAY)
    addLaunch('l-null-2', null, 'Kimliksiz', NOW - DAY)
    addLaunch('l-null-3', null, 'Kimliksiz', NOW - DAY)
    addLaunch('l-null-4', null, 'Kimliksiz', NOW - DAY)

    const overview = await service.getOverview()

    expect(overview.frequentProfiles).toEqual([
      { profileId: 'p-2', name: 'Profil 2 (yeni ad)', launchCount: 2, lastLaunchAt: NOW - DAY },
      { profileId: 'p-1', name: 'Profil 1', launchCount: 2, lastLaunchAt: NOW - 2 * DAY },
      { profileId: 'p-3', name: 'Profil 3', launchCount: 1, lastLaunchAt: NOW - 4 * DAY }
    ])
    expect(overview.frequentProfiles.some((item) => item.profileId === 'p-del')).toBe(false)
    expect(overview.stats.profileCount).toBe(3)
  })

  it('recentRuns: startedAt DESC, en fazla 10 kayıt, stepCount ve durationMs doğru', async () => {
    createAutomation('auto-a', 'Otomasyon A')
    for (let index = 0; index < 12; index += 1) {
      addRun({
        id: `run-${String(index).padStart(2, '0')}`,
        automationId: 'auto-a',
        automationName: 'Otomasyon A',
        status: index === 11 ? 'running' : index % 3 === 0 ? 'failed' : 'success',
        startedAt: NOW - (12 - index) * 60_000,
        finishedAt: index === 11 ? null : NOW - (12 - index) * 60_000 + 1000 * (index + 1),
        steps: index % 4
      })
    }

    const overview = await service.getOverview()

    expect(overview.recentRuns).toHaveLength(10)
    expect(overview.recentRuns.map((run) => run.id)).toEqual([
      'run-11',
      'run-10',
      'run-09',
      'run-08',
      'run-07',
      'run-06',
      'run-05',
      'run-04',
      'run-03',
      'run-02'
    ])
    // en son kayıt hâlâ çalışıyor: finishedAt ve durationMs null
    expect(overview.recentRuns[0]).toMatchObject({
      status: 'running',
      finishedAt: null,
      durationMs: null,
      stepCount: 3
    })
    // run-10: step count 10 % 4 = 2, süre 11 * 1000
    expect(overview.recentRuns[1]).toMatchObject({
      status: 'success',
      finishedAt: NOW - 2 * 60_000 + 11_000,
      durationMs: 11_000,
      stepCount: 2
    })
    // eski run'lar (run-00, run-01) son 10'a girmez
    expect(overview.recentRuns.some((run) => run.id === 'run-00' || run.id === 'run-01')).toBe(
      false
    )
  })

  it('7 gün ve 30 gün eşikleri: eşik anındaki run dahil, bir ms öncesi hariç', async () => {
    createAutomation('auto-a', 'Otomasyon A')
    const cases: Array<{ id: string; startedAt: number; status: RunStatusInput }> = [
      { id: 'now', startedAt: NOW, status: 'success' },
      { id: 'exact-7', startedAt: NOW - 7 * DAY, status: 'success' },
      { id: 'before-7', startedAt: NOW - 7 * DAY - 1, status: 'failed' },
      { id: 'exact-30', startedAt: NOW - 30 * DAY, status: 'failed' },
      { id: 'before-30', startedAt: NOW - 30 * DAY - 1, status: 'success' }
    ]
    for (const item of cases) {
      addRun({
        id: item.id,
        automationId: 'auto-a',
        automationName: 'Otomasyon A',
        status: item.status,
        startedAt: item.startedAt
      })
    }

    const overview = await service.getOverview()

    expect(overview.stats.runsLast7Days).toBe(2)
    expect(overview.stats.runsLast30Days).toBe(4)
    // 30 gün içindeki 4 run: now (success), exact-7 (success), before-7 (failed), exact-30 (failed)
    expect(overview.stats.successRate30Days).toBe(0.5)
    expect(overview.topAutomations).toHaveLength(1)
    expect(overview.topAutomations[0]).toMatchObject({
      automationId: 'auto-a',
      runCount: 4,
      lastRunAt: NOW,
      lastStatus: 'success'
    })
    // recentRuns tarih filtresinden bağımsızdır: before-30 da en son 10 içinde görünür
    expect(overview.recentRuns.map((run) => run.id)).toContain('before-30')
  })

  it('undoAvailableCount yalnızca undo_status=available olan işlemleri sayar', async () => {
    const availableId = operationsRepo.create({ opType: 'move', undoToken: 't-1' })
    const undoneId = operationsRepo.create({ opType: 'copy', undoToken: 't-2' })
    const failedId = operationsRepo.create({ opType: 'rename', undoToken: 't-3' })
    operationsRepo.create({ opType: 'createFolder' })
    operationsRepo.markUndone(undoneId)
    operationsRepo.markUndoFailed(failedId)

    let overview = await service.getOverview()
    expect(overview.stats.undoAvailableCount).toBe(1)

    operationsRepo.markUndone(availableId)
    overview = await service.getOverview()
    expect(overview.stats.undoAvailableCount).toBe(0)
  })

  it('trashSummary çöp öğelerinin adedini, toplam boyutunu ve en eski trashedAt değerini verir', async () => {
    writeTrashFile('op-a__bir.txt', 1024, NOW - 10 * DAY)
    writeTrashFile('op-b__iki.txt', 2048, NOW - 2 * DAY)

    const overview = await service.getOverview()

    expect(overview.trashSummary.count).toBe(2)
    expect(overview.trashSummary.sizeBytes).toBe(3072)
    expect(overview.trashSummary.oldestAt).toBeDefined()
    expect(overview.trashSummary.oldestAt!).toBeLessThan(NOW - 2 * DAY)
    expect(overview.stats.trashCount).toBe(overview.trashSummary.count)
    expect(overview.stats.trashSizeBytes).toBe(overview.trashSummary.sizeBytes)
  })
})
