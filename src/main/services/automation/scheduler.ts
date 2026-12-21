import type { AutomationStep, Condition, StepResult } from '../../../shared/schemas/automation'
import { AbortError } from './context'
import type { ExecutionContext } from './context'
import type { RunRepo } from '../../repositories/runRepo'
import { getExecutor } from './registry'
import { evaluateCondition } from './conditions'

export interface SchedulerHooks {
  runRepo?: RunRepo
}
export interface Scheduler {
  execute: (
    steps: AutomationStep[],
    ctx: ExecutionContext,
    hooks?: SchedulerHooks
  ) => Promise<StepResult[]>
}

export class SequentialScheduler implements Scheduler {
  async execute(
    steps: AutomationStep[],
    ctx: ExecutionContext,
    hooks: SchedulerHooks = {}
  ): Promise<StepResult[]> {
    const results: StepResult[] = []
    for (const [stepIndex, step] of steps.entries()) {
      if (ctx.signal.aborted) break
      ctx.stepIndex = stepIndex
      const executor = getExecutor(step.type)
      const startedAt = Date.now()
      const rowId = hooks.runRepo?.addStep({
        runId: ctx.runId,
        stepIndex,
        stepType: step.type,
        status: 'running',
        startedAt
      })
      ctx.onProgress?.({
        event: 'step:started',
        runId: ctx.runId,
        stepIndex,
        stepId: step.id,
        type: step.type
      })
      let outcome: { status: 'success' | 'failed' | 'skipped'; message?: string; details?: unknown }
      try {
        if (ctx.signal.aborted) throw new AbortError()
        if (step.condition) {
          const evaluated = evaluateCondition(step.condition as Condition, {
            vars: ctx.vars,
            state: ctx.state,
            currentFile: ctx.currentFile,
            runId: ctx.runId
          })
          if (!evaluated.result) {
            const reason = evaluated.reason ?? 'Adım koşulu sağlanmadı'
            outcome = {
              status: 'skipped',
              message: reason,
              details: {
                conditionSkipped: true,
                skipped: [{ stepIndex, opType: step.type, reason }]
              }
            }
          } else {
            if (!executor) throw new Error(`Executor kayıtlı değil: ${step.type}`)
            outcome = await executor.execute(ctx, step)
          }
        } else {
          if (!executor) throw new Error(`Executor kayıtlı değil: ${step.type}`)
          outcome = await executor.execute(ctx, step)
        }
      } catch (error) {
        if (
          error instanceof AbortError ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          outcome = { status: 'skipped', message: 'Adım iptal edildi' }
        } else {
          outcome = {
            status: 'failed',
            message: error instanceof Error ? error.message : 'Bilinmeyen adım hatası'
          }
          ctx.state.lastError = outcome.message
          ctx.log('error', outcome.message ?? 'Bilinmeyen adım hatası', {
            stepIndex,
            type: step.type
          })
        }
      }
      if (outcome.status === 'failed' && outcome.message) ctx.state.lastError = outcome.message
      const status =
        outcome.status === 'failed' && step.onError === 'skip' ? 'skipped' : outcome.status
      const result: StepResult = {
        stepIndex,
        type: step.type,
        status,
        ...(outcome.message ? { message: outcome.message } : {}),
        ...(outcome.details === undefined ? {} : { details: outcome.details })
      }
      results.push(result)
      ctx.stepResults.push(result)
      if (rowId !== undefined) {
        hooks.runRepo?.updateStep(rowId, status, {
          finishedAt: Date.now(),
          ...(outcome.message ? { message: outcome.message } : {}),
          ...(outcome.details === undefined ? {} : { details: outcome.details })
        })
      }
      ctx.onProgress?.({
        event: 'step:finished',
        runId: ctx.runId,
        stepIndex,
        stepId: step.id,
        type: step.type,
        status,
        message: outcome.message,
        meta: outcome.details
      })
      if (ctx.signal.aborted || (outcome.status === 'failed' && step.onError === 'stop')) break
    }
    return results
  }
}
