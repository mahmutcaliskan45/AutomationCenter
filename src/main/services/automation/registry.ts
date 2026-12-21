import type { AutomationStep, StepType } from '../../../shared/schemas/automation'
import type { ExecutionContext } from './context'
import type { OperationOutcome } from '../../../shared/schemas/fileOperations'

export interface StepOutcome {
  status: 'success' | 'failed' | 'skipped'
  message?: string
  details?: unknown
  operations?: OperationOutcome[]
}

export interface StepExecutor {
  type: StepType
  execute: (ctx: ExecutionContext, step: AutomationStep) => Promise<StepOutcome>
}

const executors = new Map<StepType, StepExecutor>()

export function registerExecutor(executor: StepExecutor): void {
  executors.set(executor.type, executor)
}

export function getExecutor(type: StepType): StepExecutor | undefined {
  return executors.get(type)
}

export function listExecutorTypes(): StepType[] {
  return [...executors.keys()]
}

export function clearExecutorsForTests(): void {
  executors.clear()
}
