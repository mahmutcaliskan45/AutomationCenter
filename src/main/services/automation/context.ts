import type { FileEntry } from '../../../shared/schemas/fileOperations'
import type { StepResult, StepType } from '../../../shared/schemas/automation'
import type { AutomationVariables } from './variables'
import type { FileService } from '../fileService'
import type { Launcher } from '../../infra/launcher'
import type { PdfService } from '../pdfService'

export interface AskUserRequest {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
}
export interface NotifyMessage {
  title: string
  message: string
  level?: 'info' | 'warning' | 'error'
}

export class AbortError extends Error {
  constructor(message = 'Otomasyon iptal edildi') {
    super(message)
    this.name = 'AbortError'
  }
}

export type AutomationLogLevel = 'debug' | 'info' | 'warn' | 'error'
export type AutomationProgressEvent = {
  event:
    'run:started' | 'step:started' | 'step:finished' | 'log' | 'run:finished' | 'ask' | 'notify'
  runId: string
  stepIndex?: number
  stepId?: string
  type?: StepType
  status?: string
  message?: string
  title?: string
  confirmText?: string
  cancelText?: string
  requestId?: string
  level?: 'info' | 'warning' | 'error'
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
  pdfService: PdfService
  launcher: Launcher
  state: { files: FileEntry[]; lastError?: string }
  warnings: string[]
  stepResults: StepResult[]
  startedAt: number
  runStatus?: 'running' | 'success' | 'failed' | 'cancelled'
  currentFile?: { fileName: string; fileExt: string; filePath: string; fileSizeMB: number }
  askUser: (request: AskUserRequest) => Promise<boolean>
  notify: (message: NotifyMessage) => void
  stepIndex?: number
  log: (level: AutomationLogLevel, message: string, meta?: unknown) => void
  onProgress?: (event: AutomationProgressEvent) => void
}
