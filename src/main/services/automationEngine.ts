import { randomUUID } from 'crypto'
import {
  automationDefinitionSchema,
  type AutomationDefinition,
  type AutomationDryRunResult,
  type RunResult
} from '../../shared/schemas/automation'
import type { FileService } from './fileService'
import { createFileService } from './fileService'
import type { OperationsRepo } from '../repositories/operationsRepo'
import type { AutomationRepo } from '../repositories/automationRepo'
import type { RunRepo } from '../repositories/runRepo'
import { AbortError, type AutomationProgressEvent } from './automation/context'
import type { ExecutionContext } from './automation/context'
import { registerCoreExecutors } from './automation/steps'
import { SequentialScheduler, type Scheduler } from './automation/scheduler'
import { createRunVariables } from './automation/variables'
import type { AutomationVariables } from './automation/variables'
import { logger as defaultLogger } from '../infra/logger'

export interface AutomationEngineDeps {
  automationRepo: AutomationRepo
  runRepo: RunRepo
  operationsRepo: OperationsRepo
  fileService: FileService
  /** Creates a FileService bound to a repo wrapper that tags operation rows with this runId. */
  createFileServiceForRun?: (operationsRepo: OperationsRepo) => FileService
  scheduler?: Scheduler
  logger?: {
    debug?: (message: string, meta?: unknown) => void
    info?: (message: string, meta?: unknown) => void
    warn?: (message: string, meta?: unknown) => void
    error?: (message: string, meta?: unknown) => void
  }
  now?: () => number
  createId?: () => string
}
export interface RunAutomationOptions {
  signal?: AbortSignal
  onProgress?: (event: AutomationProgressEvent) => void
}
export interface AutomationEngine {
  list: () => AutomationDefinition[]
  get: (id: string) => AutomationDefinition | undefined
  create: (definition: AutomationDefinition) => AutomationDefinition
  update: (id: string, definition: AutomationDefinition) => AutomationDefinition | undefined
  delete: (id: string) => boolean
  previewAutomation: (
    definitionOrId: AutomationDefinition | string,
    variables?: AutomationVariables
  ) => Promise<AutomationDryRunResult>
  runAutomation: (
    definitionOrId: AutomationDefinition | string,
    variables?: AutomationVariables,
    options?: RunAutomationOptions
  ) => Promise<RunResult>
  cancelRun: (runId: string) => boolean
  listActiveRuns: () => string[]
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

export function createAutomationEngine(deps: AutomationEngineDeps): AutomationEngine {
  registerCoreExecutors()
  const scheduler = deps.scheduler ?? new SequentialScheduler()
  const now = deps.now ?? Date.now
  const createId = deps.createId ?? randomUUID
  const active = new Map<string, AbortController>()
  const log = deps.logger ?? defaultLogger

  function resolveDefinition(value: AutomationDefinition | string): AutomationDefinition {
    const raw = typeof value === 'string' ? deps.automationRepo.get(value) : value
    if (!raw) throw new Error(`Otomasyon bulunamadı: ${String(value)}`)
    const parsed = automationDefinitionSchema.safeParse(raw)
    if (!parsed.success)
      throw new TypeError(
        `Geçersiz otomasyon: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`
      )
    return parsed.data
  }

  function scopedFileService(runId: string): FileService {
    const operationsRepo: OperationsRepo = {
      ...deps.operationsRepo,
      create: (op) => deps.operationsRepo.create({ ...op, runId })
    }
    return deps.createFileServiceForRun?.(operationsRepo) ?? createFileService({ operationsRepo })
  }

  function makeContext(
    definition: AutomationDefinition,
    runId: string,
    dryRun: boolean,
    signal: AbortSignal,
    fileService: FileService,
    onProgress?: (event: AutomationProgressEvent) => void,
    varsOverride: AutomationVariables = {}
  ): ExecutionContext {
    const merged = { ...(definition.variables ?? {}), ...varsOverride }
    const vars = createRunVariables(runId, merged, new Date(now()))
    const report = (
      level: 'debug' | 'info' | 'warn' | 'error',
      message: string,
      meta?: unknown
    ): void => {
      log[level]?.(`[automation:${runId}] ${message}`, meta)
      onProgress?.({ event: 'log', runId, message, meta })
    }
    return {
      runId,
      dryRun,
      signal,
      vars,
      fileService,
      state: { files: [] },
      warnings: [],
      log: report,
      onProgress
    }
  }

  async function previewAutomation(
    value: AutomationDefinition | string,
    variables: AutomationVariables = {}
  ): Promise<AutomationDryRunResult> {
    const definition = resolveDefinition(value)
    const runId = createId()
    const controller = new AbortController()
    const ctx = makeContext(definition, runId, true, controller.signal, deps.fileService)
    Object.assign(ctx.vars, variables)
    const steps = await scheduler.execute(definition.steps, ctx)
    const warnings: string[] = [...ctx.warnings]
    const planned: AutomationDryRunResult['planned'] = []
    const skipped: AutomationDryRunResult['skipped'] = []
    for (const result of steps) {
      const details = result.details as
        | {
            planned?: AutomationDryRunResult['planned']
            skipped?: AutomationDryRunResult['skipped']
            errors?: string[]
            warnings?: string[]
          }
        | undefined
      planned.push(...(details?.planned ?? []))
      skipped.push(...(details?.skipped ?? []))
      if (result.status === 'failed' && result.message) warnings.push(result.message)
      warnings.push(...(details?.warnings ?? []), ...(details?.errors ?? []))
    }
    return { planned, skipped, warnings }
  }

  async function runAutomation(
    value: AutomationDefinition | string,
    variables: AutomationVariables = {},
    options: RunAutomationOptions = {}
  ): Promise<RunResult> {
    const definition = resolveDefinition(value)
    const runId = createId()
    const startedAt = now()
    const controller = new AbortController()
    if (options.signal) {
      if (options.signal.aborted) controller.abort()
      else options.signal.addEventListener('abort', () => controller.abort(), { once: true })
    }
    active.set(runId, controller)
    const ctx = makeContext(
      definition,
      runId,
      false,
      controller.signal,
      scopedFileService(runId),
      options.onProgress,
      variables
    )
    deps.runRepo.createRun({
      id: runId,
      automationId: definition.id ?? null,
      automationName: definition.name,
      status: 'running',
      variables: ctx.vars,
      startedAt
    })
    ctx.onProgress?.({ event: 'run:started', runId, message: definition.name })
    let steps: RunResult['steps'] = []
    let status: RunResult['status'] = 'success'
    let error: string | undefined
    try {
      steps = await scheduler.execute(definition.steps, ctx, { runRepo: deps.runRepo })
      if (controller.signal.aborted) status = 'cancelled'
      else if (steps.some((step) => step.status === 'failed')) status = 'failed'
    } catch (caught) {
      error = errorText(caught)
      status = controller.signal.aborted || caught instanceof AbortError ? 'cancelled' : 'failed'
      if (status === 'failed') log.error?.(`[automation:${runId}] Çalıştırma başarısız:`, caught)
    } finally {
      active.delete(runId)
    }
    const finishedAt = now()
    const summary = {
      total: steps.length,
      succeeded: steps.filter((step) => step.status === 'success').length,
      failed: steps.filter((step) => step.status === 'failed').length,
      skipped: steps.filter((step) => step.status === 'skipped').length
    }
    if (ctx.state.lastError && !error && status === 'failed') error = ctx.state.lastError
    deps.runRepo.finishRun(runId, status, finishedAt, error, summary)
    const result: RunResult = { runId, status, startedAt, finishedAt, steps, summary }
    ctx.onProgress?.({ event: 'run:finished', runId, status, result })
    return result
  }

  function cancelRun(runId: string): boolean {
    const controller = active.get(runId)
    if (!controller) return false
    controller.abort()
    return true
  }

  return {
    list: () => deps.automationRepo.list(),
    get: (id) => deps.automationRepo.get(id),
    create: (definition) =>
      deps.automationRepo.create(automationDefinitionSchema.parse(definition)),
    update: (id, definition) =>
      deps.automationRepo.update(id, automationDefinitionSchema.parse(definition)),
    delete: (id) => deps.automationRepo.delete(id),
    previewAutomation,
    runAutomation,
    cancelRun,
    listActiveRuns: () => [...active.keys()]
  }
}
