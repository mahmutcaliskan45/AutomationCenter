import { and, asc, count, desc, eq, getTableColumns, gte, lte, sql, type SQL } from 'drizzle-orm'
import type { RunStatus, StepResultStatus, StepType } from '../../shared/schemas/automation'
import type { AppDb } from '../db/client'
import { automationRunSteps, automationRuns, automations } from '../db/schema'

export interface CreateRunInput {
  id: string
  automationId?: string | null
  automationName: string
  status?: RunStatus
  variables?: Record<string, string>
  startedAt?: number
}
export interface AddRunStepInput {
  runId: string
  stepIndex: number
  stepType: StepType
  status: StepResultStatus
  startedAt?: number | null
  finishedAt?: number | null
  message?: string | null
  details?: unknown
}
export interface RunFilters {
  limit?: number
  offset?: number
  status?: string
  automationId?: string
  fromTimestamp?: number
  toTimestamp?: number
}
export interface StatusCount {
  status: string
  count: number
}

export interface RunWithStepCount extends RunRow {
  stepCount: number
}

export interface RunRepo {
  createRun: (input: CreateRunInput) => void
  finishRun: (
    id: string,
    status: RunStatus,
    finishedAt: number,
    error?: string,
    summary?: unknown
  ) => void
  addStep: (input: AddRunStepInput) => number
  updateStep: (
    id: number,
    status: StepResultStatus,
    data?: { finishedAt?: number; message?: string; details?: unknown }
  ) => void
  listRuns: (limit?: number) => RunRow[]
  listRunsFiltered: (filters?: RunFilters) => { runs: RunRow[]; total: number }
  getRun: (id: string) => RunRow | undefined
  getRunSteps: (runId: string) => RunStepRow[]
  getRunWithSteps: (id: string) => { run: RunRow; steps: RunStepRow[] } | undefined
  /** startedAt >= since olan çalıştırma sayısı. */
  countRunsSince: (since: number) => number
  /** startedAt >= since olan çalıştırmaların durum bazında dağılımı. */
  countRunsByStatusSince: (since: number) => StatusCount[]
  /**
   * startedAt >= since olan VE automations tablosunda hâlâ mevcut bir otomasyona
   * bağlı çalıştırmalar (INNER JOIN). Silinmiş otomasyonların ve automationId'si
   * null olan çalıştırmaların kayıtları dönmez. startedAt ASC, id ASC sıralıdır.
   */
  listRunsSinceForExistingAutomations: (since: number) => RunRow[]
  /** En son çalıştırmalar (startedAt DESC, id DESC) + run başına adım sayısı. */
  listRecentRunsWithStepCount: (limit?: number) => RunWithStepCount[]
}
export interface RunRow {
  id: string
  automationId: string | null
  automationName: string
  status: string
  variablesJson: string | null
  startedAt: number
  finishedAt: number | null
  error: string | null
  summaryJson: string | null
}
export interface RunStepRow {
  id: number
  runId: string
  stepIndex: number
  stepType: string
  status: string
  startedAt: number | null
  finishedAt: number | null
  message: string | null
  detailsJson: string | null
}

function normalizedLimit(limit = 50): number {
  return Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 500) : 50
}
function normalizedOffset(offset = 0): number {
  return Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0
}

export function createRunRepo(db: AppDb): RunRepo {
  function createRun(input: CreateRunInput): void {
    db.insert(automationRuns)
      .values({
        id: input.id,
        automationId: input.automationId ?? null,
        automationName: input.automationName,
        status: input.status ?? 'running',
        variablesJson: input.variables === undefined ? null : JSON.stringify(input.variables),
        startedAt: input.startedAt ?? Date.now(),
        finishedAt: null,
        error: null,
        summaryJson: null
      })
      .run()
  }
  function finishRun(
    id: string,
    status: RunStatus,
    finishedAt: number,
    error?: string,
    summary?: unknown
  ): void {
    db.update(automationRuns)
      .set({
        status,
        finishedAt,
        error: error ?? null,
        summaryJson: summary === undefined ? null : JSON.stringify(summary)
      })
      .where(eq(automationRuns.id, id))
      .run()
  }
  function addStep(input: AddRunStepInput): number {
    const result = db
      .insert(automationRunSteps)
      .values({
        runId: input.runId,
        stepIndex: input.stepIndex,
        stepType: input.stepType,
        status: input.status,
        startedAt: input.startedAt ?? null,
        finishedAt: input.finishedAt ?? null,
        message: input.message ?? null,
        detailsJson: input.details === undefined ? null : JSON.stringify(input.details)
      })
      .run()
    return Number(result.lastInsertRowid)
  }
  function updateStep(
    id: number,
    status: StepResultStatus,
    data: { finishedAt?: number; message?: string; details?: unknown } = {}
  ): void {
    db.update(automationRunSteps)
      .set({
        status,
        ...(data.finishedAt === undefined ? {} : { finishedAt: data.finishedAt }),
        ...(data.message === undefined ? {} : { message: data.message }),
        ...(data.details === undefined ? {} : { detailsJson: JSON.stringify(data.details) })
      })
      .where(eq(automationRunSteps.id, id))
      .run()
  }
  function listRuns(limit = 50): RunRow[] {
    return db
      .select()
      .from(automationRuns)
      .orderBy(desc(automationRuns.startedAt))
      .limit(normalizedLimit(limit))
      .all()
  }
  function listRunsFiltered(filters: RunFilters = {}): { runs: RunRow[]; total: number } {
    const conditions: SQL[] = []
    if (filters.status) conditions.push(eq(automationRuns.status, filters.status))
    if (filters.automationId) conditions.push(eq(automationRuns.automationId, filters.automationId))
    if (filters.fromTimestamp !== undefined)
      conditions.push(gte(automationRuns.startedAt, filters.fromTimestamp))
    if (filters.toTimestamp !== undefined)
      conditions.push(lte(automationRuns.startedAt, filters.toTimestamp))
    const where = conditions.length ? and(...conditions) : undefined
    const total = db.select({ value: count() }).from(automationRuns).where(where).get()?.value ?? 0
    const runs = db
      .select()
      .from(automationRuns)
      .where(where)
      .orderBy(desc(automationRuns.startedAt))
      .limit(normalizedLimit(filters.limit))
      .offset(normalizedOffset(filters.offset))
      .all()
    return { runs, total }
  }
  function getRun(id: string): RunRow | undefined {
    return db.select().from(automationRuns).where(eq(automationRuns.id, id)).get()
  }
  function getRunSteps(runId: string): RunStepRow[] {
    return db
      .select()
      .from(automationRunSteps)
      .where(eq(automationRunSteps.runId, runId))
      .orderBy(asc(automationRunSteps.stepIndex))
      .all()
  }
  function getRunWithSteps(id: string): { run: RunRow; steps: RunStepRow[] } | undefined {
    const run = getRun(id)
    return run ? { run, steps: getRunSteps(id) } : undefined
  }
  function countRunsSince(since: number): number {
    return (
      db
        .select({ value: count() })
        .from(automationRuns)
        .where(gte(automationRuns.startedAt, since))
        .get()?.value ?? 0
    )
  }
  function countRunsByStatusSince(since: number): StatusCount[] {
    return db
      .select({ status: automationRuns.status, count: count() })
      .from(automationRuns)
      .where(gte(automationRuns.startedAt, since))
      .groupBy(automationRuns.status)
      .all()
  }
  function listRunsSinceForExistingAutomations(since: number): RunRow[] {
    return db
      .select({ run: automationRuns })
      .from(automationRuns)
      .innerJoin(automations, eq(automations.id, automationRuns.automationId))
      .where(gte(automationRuns.startedAt, since))
      .orderBy(asc(automationRuns.startedAt), asc(automationRuns.id))
      .all()
      .map((row) => row.run)
  }
  function listRecentRunsWithStepCount(limit = 10): RunWithStepCount[] {
    // Drizzle sql şablonunda sütunlar niteliksiz basıldığı için (alt sorguda yanlış
    // tabloya çözümlenir) korelasyonlu alt sorgu tablo adlarıyla açık yazılır.
    const steps =
      sql<number>`(select count(*) from automation_run_steps where automation_run_steps.run_id = automation_runs.id)`.mapWith(
        Number
      )
    return db
      .select({ ...getTableColumns(automationRuns), stepCount: steps })
      .from(automationRuns)
      .orderBy(desc(automationRuns.startedAt), desc(automationRuns.id))
      .limit(normalizedLimit(limit))
      .all()
  }
  return {
    createRun,
    finishRun,
    addStep,
    updateStep,
    listRuns,
    listRunsFiltered,
    getRun,
    getRunSteps,
    getRunWithSteps,
    countRunsSince,
    countRunsByStatusSince,
    listRunsSinceForExistingAutomations,
    listRecentRunsWithStepCount
  }
}
