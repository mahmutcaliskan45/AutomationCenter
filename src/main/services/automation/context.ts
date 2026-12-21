import type { FileEntry } from '../../../shared/schemas/fileOperations'
import type { StepType } from '../../../shared/schemas/automation'
import type { AutomationVariables } from './variables'
import type { FileService } from '../fileService'

export class AbortError extends Error {
  constructor(message = 'Otomasyon iptal edildi') {
    super(message)
    this.name = 'AbortError'
  }
}

export type AutomationLogLevel = 'debug' | 'info' | 'warn' | 'error'
export type AutomationProgressEvent = {
  event: 'run:started' | 'step:started' | 'step:finished' | 'log' | 'run:finished'
  runId: string
  stepIndex?: number
  stepId?: string
  type?: StepType
  status?: string
  message?: string
  meta?: unknown
  result?: unknown
}

export interface ExecutionContext {
  runId: string
  dryRun: boolean
  signal: AbortSignal
  vars: AutomationVariables
  /** Main-process-only dependencies are attached to a run context, never exposed over IPC. */
  fileService: FileService
  state: { files: FileEntry[]; lastError?: string }
  warnings: string[]
  stepIndex?: number
  log: (level: AutomationLogLevel, message: string, meta?: unknown) => void
  onProgress?: (event: AutomationProgressEvent) => void
}
