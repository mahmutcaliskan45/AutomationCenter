import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC } from '../../shared/ipc'
import {
  automationDefinitionSchema,
  automationIdSchema,
  automationPreviewRequestSchema,
  automationRunRequestSchema,
  automationUpdateRequestSchema,
  type AutomationRunEvent
} from '../../shared/schemas/automation'
import type { IpcResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { logger } from '../infra/logger'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createAutomationEngine, type AutomationEngine } from '../services/automationEngine'
import { createFileService } from '../services/fileService'

let engine: AutomationEngine | undefined
function getEngine(): AutomationEngine {
  if (engine) return engine
  const db = getDb()
  const operationsRepo = createOperationsRepo(db)
  const fileService = createFileService({ operationsRepo })
  engine = createAutomationEngine({
    automationRepo: createAutomationRepo(db),
    runRepo: createRunRepo(db),
    operationsRepo,
    fileService,
    createFileServiceForRun: (repo) => createFileService({ operationsRepo: repo }),
    logger
  })
  return engine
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

export function registerAutomationsIpc(): void {
  ipcMain.handle(IPC.automationsList, (): IpcResult<ReturnType<AutomationEngine['list']>> => {
    try {
      return { ok: true, data: getEngine().list() }
    } catch (error) {
      return failure('[automations:list]', error)
    }
  })
  ipcMain.handle(IPC.automationsGet, (_event, rawId: unknown) => {
    const parsed = automationIdSchema.safeParse(rawId)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: getEngine().get(parsed.data) ?? null }
    } catch (error) {
      return failure('[automations:get]', error)
    }
  })
  ipcMain.handle(IPC.automationsCreate, (_event, rawDefinition: unknown) => {
    const parsed = automationDefinitionSchema.safeParse(rawDefinition)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: getEngine().create(parsed.data) }
    } catch (error) {
      return failure('[automations:create]', error)
    }
  })
  ipcMain.handle(IPC.automationsUpdate, (_event, rawId: unknown, rawDefinition: unknown) => {
    const parsed = automationUpdateRequestSchema.safeParse({ id: rawId, definition: rawDefinition })
    if (!parsed.success) return invalid(parsed.error)
    try {
      const updated = getEngine().update(parsed.data.id, parsed.data.definition)
      return updated ? { ok: true, data: updated } : { ok: false, error: 'Otomasyon bulunamadı' }
    } catch (error) {
      return failure('[automations:update]', error)
    }
  })
  ipcMain.handle(IPC.automationsDelete, (_event, rawId: unknown) => {
    const parsed = automationIdSchema.safeParse(rawId)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: { deleted: getEngine().delete(parsed.data) } }
    } catch (error) {
      return failure('[automations:delete]', error)
    }
  })
  ipcMain.handle(
    IPC.automationPreview,
    async (_event, rawDefinition: unknown, rawVariables: unknown) => {
      const parsed = automationPreviewRequestSchema.safeParse({
        definition: rawDefinition,
        variables: rawVariables
      })
      if (!parsed.success) return invalid(parsed.error)
      try {
        return {
          ok: true,
          data: await getEngine().previewAutomation(parsed.data.definition, parsed.data.variables)
        }
      } catch (error) {
        return failure('[automation:preview]', error)
      }
    }
  )
  ipcMain.handle(
    IPC.automationRun,
    async (event: IpcMainInvokeEvent, rawDefinition: unknown, rawVariables: unknown) => {
      const parsed = automationRunRequestSchema.safeParse({
        definition: rawDefinition,
        variables: rawVariables
      })
      if (!parsed.success) return invalid(parsed.error)
      try {
        const result = await getEngine().runAutomation(
          parsed.data.definition,
          parsed.data.variables,
          {
            onProgress: (progress) => {
              if (!event.sender.isDestroyed())
                event.sender.send(IPC.automationRunEvent, progress as AutomationRunEvent)
            }
          }
        )
        return { ok: true, data: result }
      } catch (error) {
        return failure('[automation:run]', error)
      }
    }
  )
  ipcMain.handle(IPC.automationCancel, (_event, rawRunId: unknown) => {
    const parsed = automationIdSchema.safeParse(rawRunId)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: { cancelled: getEngine().cancelRun(parsed.data) } }
    } catch (error) {
      return failure('[automation:cancel]', error)
    }
  })
}
