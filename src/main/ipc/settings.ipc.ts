import { ipcMain } from 'electron'
import log from 'electron-log/main'
import { IPC } from '../../shared/ipc'
import { settingKeySchema, settingValueSchemas } from '../../shared/schemas/settings'
import type { SettingsSetResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { setCurrentLanguage } from '../infra/currentLanguage'
import { logger, type LogLevel } from '../infra/logger'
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
  ipcMain.handle(IPC.settingsSet, (event, key: unknown, value: unknown): SettingsSetResult => {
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
    } catch (error) {
      log.error('[settings:set] Ayar kaydedilemedi:', error)
      return { ok: false, error: 'Ayar kaydedilemedi' }
    }

    // logLevel kaydedildiyse günlük seviyesini çalışma zamanında uygula.
    // logger henüz initialize edilmediyse setLevel yeni seviyeyi saklar; ilk
    // initialize çağrısı transport'ları bu seviyeyle kurar. Uygulama hatası
    // kaydetmeyi başarısız saymaz.
    if (parsedKey.data === 'logLevel') {
      try {
        logger.setLevel(parsedValue.data as LogLevel)
        logger.info('[settings:set] Günlük seviyesi güncellendi:', parsedValue.data)
      } catch (error) {
        log.error('[settings:set] Günlük seviyesi uygulanamadı:', error)
      }
    }

    // language kaydedildiyse renderer'a haber ver; tüm pencereler anında güncellenir.
    // Yayın başarısız olsa bile ayar DB'ye yazılmıştır, kayıt başarılı sayılır.
    if (parsedKey.data === 'language') {
      // Main'deki güncel dili güncelle: renderer reload olduğunda preload senkron
      // kanaldan eski değil yeni dili okur (reload flash önlenir).
      setCurrentLanguage(parsedValue.data as 'tr' | 'en')
      try {
        event?.sender?.send(IPC.settingsLanguageChanged, { language: parsedValue.data })
        logger.info('[settings:set] Dil değişikliği yayınlandı:', parsedValue.data)
      } catch (error) {
        log.error('[settings:set] Dil değişikliği yayınlanamadı:', error)
      }
    }

    return { ok: true }
  })
}

export function registerSettingsIpc(): void {
  registerSettingsGet()
  registerSettingsSet()
}
