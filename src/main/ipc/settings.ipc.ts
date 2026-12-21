import { ipcMain } from 'electron'
import log from 'electron-log/main'
import { IPC } from '../../shared/ipc'
import { settingKeySchema, settingValueSchemas } from '../../shared/schemas/settings'
import type { SettingsSetResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { createSettingsRepo } from '../repositories/settingsRepo'

function registerSettingsGet(): void {
  ipcMain.handle(IPC.settingsGet, (_event, key: unknown): unknown => {
    const parsedKey = settingKeySchema.safeParse(key)
    if (!parsedKey.success) {
      log.warn('[settings:get] Geçersiz ayar anahtarı:', key)
      return undefined
    }

    try {
      return createSettingsRepo(getDb()).get(parsedKey.data)
    } catch (error) {
      log.error('[settings:get] Ayar okunamadı:', error)
      return undefined
    }
  })
}

function registerSettingsSet(): void {
  ipcMain.handle(IPC.settingsSet, (_event, key: unknown, value: unknown): SettingsSetResult => {
    const parsedKey = settingKeySchema.safeParse(key)
    if (!parsedKey.success) {
      return { ok: false, error: 'Geçersiz ayar anahtarı' }
    }

    const parsedValue = settingValueSchemas[parsedKey.data].safeParse(value)
    if (!parsedValue.success) {
      const detail = parsedValue.error.issues.map((issue) => issue.message).join('; ')
      return { ok: false, error: `Geçersiz değer (${parsedKey.data}): ${detail}` }
    }

    try {
      createSettingsRepo(getDb()).set(parsedKey.data, parsedValue.data)
      return { ok: true }
    } catch (error) {
      log.error('[settings:set] Ayar kaydedilemedi:', error)
      return { ok: false, error: 'Ayar kaydedilemedi' }
    }
  })
}

export function registerSettingsIpc(): void {
  registerSettingsGet()
  registerSettingsSet()
}
