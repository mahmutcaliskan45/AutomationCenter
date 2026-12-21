import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { trashFileNameSchema, trashPurgeExpiredSchema } from '../../shared/schemas/history'
import type { IpcResult } from '../../shared/types/api'
import { logger } from '../infra/logger'
import { getHistoryService } from './history.ipc'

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

export function registerTrashIpc(): void {
  ipcMain.handle(IPC.trashList, () => {
    try {
      return { ok: true, data: getHistoryService().listTrash() }
    } catch (error) {
      return failure('[trash:list]', error)
    }
  })

  ipcMain.handle(IPC.trashRestore, (_event, rawFileName: unknown) => {
    const parsed = trashFileNameSchema.safeParse(rawFileName)
    if (!parsed.success) return invalid(parsed.error)
    try {
      return { ok: true, data: getHistoryService().restoreTrashItem(parsed.data) }
    } catch (error) {
      return failure('[trash:restore]', error)
    }
  })

  ipcMain.handle(IPC.trashPurge, (_event, rawFileName: unknown) => {
    const parsed = trashFileNameSchema.safeParse(rawFileName)
    if (!parsed.success) return invalid(parsed.error)
    try {
      getHistoryService().purgeTrashItem(parsed.data)
      return { ok: true, data: { purged: true as const } }
    } catch (error) {
      return failure('[trash:purge]', error)
    }
  })

  ipcMain.handle(IPC.trashPurgeExpired, (_event, rawRequest: unknown) => {
    const parsed = trashPurgeExpiredSchema.safeParse(rawRequest ?? {})
    if (!parsed.success) return invalid(parsed.error)
    try {
      return {
        ok: true,
        data: { removed: getHistoryService().purgeExpired(parsed.data.olderThanDays) }
      }
    } catch (error) {
      return failure('[trash:purge-expired]', error)
    }
  })
}
