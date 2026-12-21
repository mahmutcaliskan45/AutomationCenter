import { desc, eq, asc } from 'drizzle-orm'
import type { RunStatus, StepResultStatus, StepType } from '../../shared/schemas/automation'
import type { AppDb } from '../db/client'
import { automationRunSteps, automationRuns } from '../db/schema'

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
  getRun: (id: string) => RunRow | undefined
  getRunSteps: (runId: string) => RunStepRow[]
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
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 500) : 50
    return db
      .select()
      .from(automationRuns)
      .orderBy(desc(automationRuns.startedAt))
      .limit(safeLimit)
      .all()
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
  return { createRun, finishRun, addStep, updateStep, listRuns, getRun, getRunSteps }
}
