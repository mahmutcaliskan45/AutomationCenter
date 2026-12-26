import type {
  DashboardOverview,
  FrequentProfile,
  RecentRun,
  TopAutomation,
  TrashSummary
} from '../../shared/types/api'
import type { TrashService } from '../infra/trash'
import type { AutomationRepo } from '../repositories/automationRepo'
import type { OperationsRepo } from '../repositories/operationsRepo'
import type { ProfileLaunchInput } from '../repositories/workProfilesRepo'
import type { RunRepo, RunRow } from '../repositories/runRepo'
import type { WorkProfilesRepo } from '../repositories/workProfilesRepo'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const RECENT_WINDOW_DAYS = 30
const RECENT_RUN_LIMIT = 10
const TOP_LIMIT = 5

export interface DashboardServiceDeps {
  automationRepo: Pick<AutomationRepo, 'countUserAutomations'>
  workProfilesRepo: Pick<WorkProfilesRepo, 'count' | 'listLaunchesForExistingProfilesSince'>
  runRepo: Pick<
    RunRepo,
    | 'countRunsSince'
    | 'countRunsByStatusSince'
    | 'listRunsSinceForExistingAutomations'
    | 'listRecentRunsWithStepCount'
  >
  operationsRepo: Pick<OperationsRepo, 'countUndoAvailable'>
  trash: Pick<TrashService, 'listTrash'>
  now?: () => number
}

export interface DashboardService {
  getOverview: () => Promise<DashboardOverview>
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, 'tr')
}

/**
 * Girdi startedAt ASC sıralı gelmelidir. Gruplar runCount DESC, lastRunAt DESC
 * (eşitlikte ad ASC) sıralanır; en fazla TOP_LIMIT öğe döner. Ad ve son durum,
 * en son çalıştırmanın snapshot'ından gelir.
 */
function buildTopAutomations(runs: RunRow[]): TopAutomation[] {
  const grouped = new Map<string, TopAutomation>()
  for (const run of runs) {
    if (!run.automationId) continue
    const existing = grouped.get(run.automationId)
    if (!existing) {
      grouped.set(run.automationId, {
        automationId: run.automationId,
        name: run.automationName,
        runCount: 1,
        lastRunAt: run.startedAt,
        lastStatus: run.status
      })
      continue
    }
    existing.runCount += 1
    if (run.startedAt >= existing.lastRunAt) {
      existing.lastRunAt = run.startedAt
      existing.lastStatus = run.status
      existing.name = run.automationName
    }
  }
  return [...grouped.values()]
    .sort(
      (a, b) => b.runCount - a.runCount || b.lastRunAt - a.lastRunAt || compareText(a.name, b.name)
    )
    .slice(0, TOP_LIMIT)
}

/** Girdi launchedAt ASC sıralı gelmelidir. Sıralama runCount DESC, lastLaunchAt DESC. */
function buildFrequentProfiles(launches: ProfileLaunchInput[]): FrequentProfile[] {
  const grouped = new Map<string, FrequentProfile>()
  for (const launch of launches) {
    if (!launch.profileId) continue
    const existing = grouped.get(launch.profileId)
    if (!existing) {
      grouped.set(launch.profileId, {
        profileId: launch.profileId,
        name: launch.profileName,
        launchCount: 1,
        lastLaunchAt: launch.launchedAt
      })
      continue
    }
    existing.launchCount += 1
    if (launch.launchedAt >= existing.lastLaunchAt) {
      existing.lastLaunchAt = launch.launchedAt
      existing.name = launch.profileName
    }
  }
  return [...grouped.values()]
    .sort(
      (a, b) =>
        b.launchCount - a.launchCount ||
        b.lastLaunchAt - a.lastLaunchAt ||
        compareText(a.name, b.name)
    )
    .slice(0, TOP_LIMIT)
}

function buildTrashSummary(items: ReturnType<TrashService['listTrash']>): TrashSummary {
  if (items.length === 0) return { count: 0, sizeBytes: 0 }
  let sizeBytes = 0
  let oldestAt = items[0].trashedAt
  for (const item of items) {
    sizeBytes += item.size
    if (item.trashedAt < oldestAt) oldestAt = item.trashedAt
  }
  return { count: items.length, sizeBytes, oldestAt }
}

export function createDashboardService(deps: DashboardServiceDeps): DashboardService {
  const now = deps.now ?? Date.now

  async function getOverview(): Promise<DashboardOverview> {
    const current = now()
    const since30 = current - RECENT_WINDOW_DAYS * MS_PER_DAY
    const since7 = current - 7 * MS_PER_DAY

    const automationCount = deps.automationRepo.countUserAutomations()
    const profileCount = deps.workProfilesRepo.count()
    const runsLast7Days = deps.runRepo.countRunsSince(since7)
    const statusCounts = deps.runRepo.countRunsByStatusSince(since30)
    const runsLast30Days = statusCounts.reduce((total, row) => total + row.count, 0)
    const successCount = statusCounts.find((row) => row.status === 'success')?.count ?? 0
    const successRate30Days = runsLast30Days === 0 ? null : successCount / runsLast30Days
    const undoAvailableCount = deps.operationsRepo.countUndoAvailable()

    const trashSummary = buildTrashSummary(deps.trash.listTrash())
    const topAutomations = buildTopAutomations(
      deps.runRepo.listRunsSinceForExistingAutomations(since30)
    )
    const frequentProfiles = buildFrequentProfiles(
      deps.workProfilesRepo.listLaunchesForExistingProfilesSince(since30)
    )
    const recentRuns: RecentRun[] = deps.runRepo
      .listRecentRunsWithStepCount(RECENT_RUN_LIMIT)
      .map((run) => ({
        id: run.id,
        automationId: run.automationId,
        automationName: run.automationName,
        status: run.status,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        durationMs: run.finishedAt === null ? null : run.finishedAt - run.startedAt,
        stepCount: run.stepCount
      }))

    return {
      stats: {
        automationCount,
        profileCount,
        runsLast7Days,
        runsLast30Days,
        successRate30Days,
        trashCount: trashSummary.count,
        trashSizeBytes: trashSummary.sizeBytes,
        undoAvailableCount
      },
      topAutomations,
      frequentProfiles,
      recentRuns,
      trashSummary,
      generatedAt: current
    }
  }

  return { getOverview }
}
