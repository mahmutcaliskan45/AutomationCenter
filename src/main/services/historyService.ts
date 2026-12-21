import type { AutomationDefinition, RunResult } from '../../shared/schemas/automation'
import type { AutomationEngine, RunAutomationOptions } from './automationEngine'
import type { OperationFilters, OperationRow, OperationsRepo } from '../repositories/operationsRepo'
import type { AutomationRepo } from '../repositories/automationRepo'
import type { RunFilters, RunRepo, RunRow, RunStepRow } from '../repositories/runRepo'
import type { SettingsRepo } from '../repositories/settingsRepo'
import { applyUndo, type UndoOpType, type UndoPayload } from '../infra/undoManager'
import type { TrashItem, TrashService } from '../infra/trash'

export interface UndoOperationResult {
  operationId: string
  status: 'undone' | 'failed'
  error?: string
}

export interface HistoryService {
  listRuns: (filters?: RunFilters) => { runs: RunRow[]; total: number }
  getRunDetail: (
    runId: string
  ) => { run: RunRow; steps: RunStepRow[]; operations: OperationRow[] } | undefined
  rerun: (
    runId: string,
    options?: {
      overrideVariables?: Record<string, string>
      onProgress?: RunAutomationOptions['onProgress']
      signal?: AbortSignal
    }
  ) => Promise<RunResult>
  listOperations: (filters?: OperationFilters) => {
    operations: OperationRow[]
    total: number
  }
  undoOperation: (operationId: string) => Promise<OperationRow>
  undoRun: (runId: string) => Promise<UndoOperationResult[]>
  listTrash: () => TrashItem[]
  restoreTrashItem: (fileName: string) => { restoredPath: string }
  purgeTrashItem: (fileName: string) => void
  purgeExpired: (olderThanDays?: number) => number
}

export interface HistoryServiceDeps {
  runRepo: RunRepo
  operationsRepo: OperationsRepo
  automationRepo: AutomationRepo
  automationEngine: Pick<AutomationEngine, 'runAutomation'>
  trash: TrashService
  settingsRepo: Pick<SettingsRepo, 'get'>
  applyUndo?: (opType: UndoOpType, payload: UndoPayload) => Promise<void>
  now?: () => number
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

const RUN_SCOPED_VARIABLES = new Set([
  'runId',
  'date',
  'time',
  'fileName',
  'fileExt',
  'filePath',
  'fileSizeMB'
])

function withoutRunScopedVariables(variables: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(variables).filter(([key]) => !RUN_SCOPED_VARIABLES.has(key))
  )
}

function parseVariables(value: string | null): Record<string, string> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return withoutRunScopedVariables(
      Object.fromEntries(
        Object.entries(parsed).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string'
        )
      )
    )
  } catch {
    return {}
  }
}

function undoTypeFor(opType: string): UndoOpType {
  if (opType === 'move' || opType === 'rename' || opType === 'copy' || opType === 'delete')
    return opType
  if (opType.startsWith('pdf_') || opType.startsWith('docx_')) return 'pdf_output'
  throw new Error(`Bu işlem türü geri alınamıyor: ${opType}`)
}

function parseUndoPayload(raw: string | null): UndoPayload {
  if (!raw) throw new Error('Geri alma verisi bulunamadı')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Geri alma verisi okunamadı')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Geri alma verisi geçersiz')
  }
  return parsed as UndoPayload
}

export function createHistoryService(deps: HistoryServiceDeps): HistoryService {
  const now = deps.now ?? Date.now
  const apply = deps.applyUndo ?? applyUndo
  const undoInProgress = new Set<string>()

  function listRuns(filters: RunFilters = {}): { runs: RunRow[]; total: number } {
    return deps.runRepo.listRunsFiltered(filters)
  }

  function getRunDetail(
    runId: string
  ): { run: RunRow; steps: RunStepRow[]; operations: OperationRow[] } | undefined {
    const detail = deps.runRepo.getRunWithSteps(runId)
    if (!detail) return undefined
    return { ...detail, operations: deps.operationsRepo.listByRun(runId) }
  }

  async function rerun(
    runId: string,
    options: {
      overrideVariables?: Record<string, string>
      onProgress?: RunAutomationOptions['onProgress']
      signal?: AbortSignal
    } = {}
  ): Promise<RunResult> {
    const run = deps.runRepo.getRun(runId)
    if (!run) throw new Error('Çalıştırma geçmişi bulunamadı')
    if (!run.automationId) throw new Error('Bu çalıştırma kayıtlı bir otomasyona bağlı değil')
    const definition = deps.automationRepo.get(run.automationId)
    if (!definition) throw new Error('Otomasyon silinmiş; yeniden çalıştırılamıyor')
    const rerunDefinition: AutomationDefinition = {
      ...definition,
      ...(definition.variables
        ? { variables: withoutRunScopedVariables(definition.variables) }
        : {})
    }
    const variables = {
      ...parseVariables(run.variablesJson),
      ...withoutRunScopedVariables(options.overrideVariables ?? {})
    }
    if (options.onProgress || options.signal) {
      return deps.automationEngine.runAutomation(rerunDefinition, variables, {
        ...(options.onProgress ? { onProgress: options.onProgress } : {}),
        ...(options.signal ? { signal: options.signal } : {})
      })
    }
    return deps.automationEngine.runAutomation(rerunDefinition, variables)
  }

  function listOperations(filters: OperationFilters = {}): {
    operations: OperationRow[]
    total: number
  } {
    return deps.operationsRepo.listOperationsFiltered(filters)
  }

  async function undoOperation(operationId: string): Promise<OperationRow> {
    const operation = deps.operationsRepo.getById(operationId)
    if (!operation) throw new Error('İşlem kaydı bulunamadı')
    if (!operation.undoToken) throw new Error('Bu işlem için geri alma bilgisi yok')
    if (operation.undoStatus !== 'available') {
      throw new Error(
        operation.undoStatus === 'undone'
          ? 'Bu işlem daha önce geri alındı'
          : operation.undoStatus === 'failed'
            ? 'Bu işlem için geri alma başarısız oldu'
            : 'Bu işlem geri alınabilir durumda değil'
      )
    }
    if (undoInProgress.has(operationId)) throw new Error('Bu işlem zaten geri alınıyor')

    undoInProgress.add(operationId)
    try {
      const undoType = undoTypeFor(operation.opType)
      const payload = parseUndoPayload(operation.undoPayloadJson)
      await apply(undoType, payload)
      deps.operationsRepo.markUndone(operationId, now())
      const updated = deps.operationsRepo.getById(operationId)
      if (!updated) throw new Error('Geri alındı ancak işlem kaydı tekrar okunamadı')
      return updated
    } catch (error) {
      deps.operationsRepo.markUndoFailed(operationId)
      throw new Error(errorMessage(error), { cause: error })
    } finally {
      undoInProgress.delete(operationId)
    }
  }

  async function undoRun(runId: string): Promise<UndoOperationResult[]> {
    const operations = deps.operationsRepo.listByRun(runId).reverse()
    const results: UndoOperationResult[] = []
    for (const operation of operations) {
      if (!operation.undoToken || operation.undoStatus !== 'available') {
        results.push({
          operationId: operation.id,
          status: 'failed',
          error: 'İşlem geri alınabilir durumda değil'
        })
        continue
      }
      try {
        await undoOperation(operation.id)
        results.push({ operationId: operation.id, status: 'undone' })
      } catch (error) {
        results.push({ operationId: operation.id, status: 'failed', error: errorMessage(error) })
      }
    }
    return results
  }

  function listTrash(): TrashItem[] {
    return deps.trash.listTrash()
  }

  function restoreTrashItem(fileName: string): { restoredPath: string } {
    const delimiter = fileName.indexOf('__')
    if (delimiter <= 0) throw new Error('Çöp öğesi adı geçersiz; geri yüklenemiyor')
    const opId = fileName.slice(0, delimiter)
    return deps.trash.restoreFromTrash(opId)
  }

  function purgeTrashItem(fileName: string): void {
    deps.trash.purgeTrashItem(fileName)
  }

  function purgeExpired(olderThanDays?: number): number {
    const configured = deps.settingsRepo.get<number>('trashRetentionDays')
    const days =
      olderThanDays ?? (configured && configured >= 1 && configured <= 365 ? configured : 14)
    return deps.trash.purgeTrash(days)
  }

  return {
    listRuns,
    getRunDetail,
    rerun,
    listOperations,
    undoOperation,
    undoRun,
    listTrash,
    restoreTrashItem,
    purgeTrashItem,
    purgeExpired
  }
}
