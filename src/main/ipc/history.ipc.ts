import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC } from '../../shared/ipc'
import {
  historyGetRunSchema,
  historyOperationFiltersSchema,
  historyRerunSchema,
  historyRunFiltersSchema,
  historyUndoOperationSchema,
  historyUndoRunSchema
} from '../../shared/schemas/history'
import type { IpcResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { logger } from '../infra/logger'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createSettingsRepo } from '../repositories/settingsRepo'
import { createTrashService } from '../infra/trash'
import { appPaths } from '../infra/appPaths'
import { createHistoryService, type HistoryService } from '../services/historyService'
import { forwardAutomationProgress, getAutomationEngine } from './automations.ipc'
import type { AutomationProgressEvent } from '../services/automation/context'

let service: HistoryService | undefined

export function getHistoryService(): HistoryService {
  if (service) return service
  const db = getDb()
  service = createHistoryService({
    runRepo: createRunRepo(db),
    operationsRepo: createOperationsRepo(db),
    automationRepo: createAutomationRepo(db),
    automationEngine: getAutomationEngine(),
    trash: createTrashService({ trashDir: appPaths.trashDir }),
    settingsRepo: createSettingsRepo(db)
  })
  return service
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}
function invalid<T>(error: { issues: Array<{ message: string }> }): IpcResult<T> {
  return {
    ok: false,
    error: `Geçersiz istek: ${error.issues.map((issue) => issue.message).join('; ')}`
  }
}
function failure<T>(scope: string, error: unknown): IpcResult<T> {
  logger.error(`${scope} Hata:`, error)
  return { ok: false, error: errorMessage(error) }
}

export function registerHistoryIpc(): void {
  ipcMain.handle(IPC.historyListRuns, (_event, rawFilters: unknown) => {
    const parsed = historyRunFiltersSchema.safeParse(rawFilters ?? {})
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: getHistoryService().listRuns(parsed.data) }
    } catch (error) {
      return failure('[history:list-runs]', error)
    }
  })

  ipcMain.handle(IPC.historyGetRun, (_event, rawRunId: unknown) => {
    const parsed = historyGetRunSchema.safeParse(rawRunId)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: getHistoryService().getRunDetail(parsed.data) ?? null }
    } catch (error) {
      return failure('[history:get-run]', error)
    }
  })

  ipcMain.handle(IPC.historyRerun, async (event: IpcMainInvokeEvent, rawRequest: unknown) => {
    const parsed = historyRerunSchema.safeParse(rawRequest)
    if (!parsed.success) return invalid(parsed.error)
    const controller = new AbortController()
    const cancelOnDestroyed = (): void => controller.abort()
    const onProgress = (progress: AutomationProgressEvent): void =>
      forwardAutomationProgress(event.sender, progress)
    event.sender.once('destroyed', cancelOnDestroyed)
    try {
      return {
        ok: true,
        data: await getHistoryService().rerun(parsed.data.runId, {
          overrideVariables: parsed.data.overrideVariables,
          onProgress,
          signal: controller.signal
        })
      }
    } catch (error) {
      return failure('[history:rerun]', error)
    } finally {
      event.sender.removeListener('destroyed', cancelOnDestroyed)
    }
  })

  ipcMain.handle(IPC.historyUndoOperation, async (_event, rawOperationId: unknown) => {
    const parsed = historyUndoOperationSchema.safeParse(rawOperationId)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: await getHistoryService().undoOperation(parsed.data) }
    } catch (error) {
      return failure('[history:undo-operation]', error)
    }
  })

  ipcMain.handle(IPC.historyUndoRun, async (_event, rawRunId: unknown) => {
    const parsed = historyUndoRunSchema.safeParse(rawRunId)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: await getHistoryService().undoRun(parsed.data) }
    } catch (error) {
      return failure('[history:undo-run]', error)
    }
  })

  ipcMain.handle(IPC.historyListOperations, (_event, rawFilters: unknown) => {
    const parsed = historyOperationFiltersSchema.safeParse(rawFilters ?? {})
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: getHistoryService().listOperations(parsed.data) }
    } catch (error) {
      return failure('[history:list-operations]', error)
    }
  })
}
