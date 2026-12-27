import type { IpcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import type { Language } from '../../shared/schemas/settings'

/**
 * Main sürecin güncel arayüz dili. whenReady'de DB/registry'den belirlenir ve
 * settings:set ile dil değiştiğinde güncellenir. Preload, renderer ilk karesini
 * doğru dille çizebilsin diye bu değeri senkron IPC ile okur.
 */
let currentLanguage: Language = 'tr'

export function getCurrentLanguage(): Language {
  return currentLanguage
}

export function setCurrentLanguage(language: Language): void {
  currentLanguage = language
}

/**
 * `app:get-initial-language` senkron kanalını kaydeder. Renderer her yüklendiğinde
 * (reload dahil) preload güncel dili buradan okur; eski argv değeri kullanılmaz.
 */
export function registerCurrentLanguageIpc(ipc: Pick<IpcMain, 'on'>): void {
  ipc.on(IPC.appGetInitialLanguageSync, (event) => {
    event.returnValue = currentLanguage
  })
}
