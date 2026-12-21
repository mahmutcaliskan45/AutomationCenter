import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { safeRootsIdSchema, safeRootsPathSchema } from '../../shared/schemas/safeRoots'
import type { SafeRootsListResult, SafeRootsMutationResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { PathGuardError } from '../infra/errors'
import { logger } from '../infra/logger'
import { createSafeRootsRepo } from '../repositories/safeRootsRepo'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

function describeZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues.map((issue) => issue.message).join('; ')
}

export function registerSafeRootsIpc(): void {
  ipcMain.handle(IPC.safeRootsList, (): SafeRootsListResult => {
    try {
      return createSafeRootsRepo(getDb()).list()
    } catch (error) {
      logger.error('[safe-roots:list] Kökler listelenemedi:', error)
      return { ok: false, error: 'Güvenli kökler listelenemedi' }
    }
  })

  ipcMain.handle(IPC.safeRootsAdd, (_event, rawPath: unknown): SafeRootsMutationResult => {
    const parsed = safeRootsPathSchema.safeParse(rawPath)
    if (!parsed.success) {
      return { ok: false, error: `Geçersiz yol: ${describeZodError(parsed.error)}` }
    }

    try {
      createSafeRootsRepo(getDb()).add(parsed.data)
      return { ok: true }
    } catch (error) {
      if (error instanceof PathGuardError) {
        logger.warn('[safe-roots:add] Reddedildi:', error.message)
      } else {
        logger.error('[safe-roots:add] Kök eklenemedi:', error)
      }
      return { ok: false, error: errorMessage(error) }
    }
  })

  ipcMain.handle(IPC.safeRootsRemove, (_event, rawId: unknown): SafeRootsMutationResult => {
    const parsed = safeRootsIdSchema.safeParse(rawId)
    if (!parsed.success) {
      return { ok: false, error: `Geçersiz kimlik: ${describeZodError(parsed.error)}` }
    }

    try {
      createSafeRootsRepo(getDb()).remove(parsed.data)
      return { ok: true }
    } catch (error) {
      logger.error('[safe-roots:remove] Kök kaldırılamadı:', error)
      return { ok: false, error: errorMessage(error) }
    }
  })
}
