import { create } from 'zustand'

import type { Language } from '../../../shared/schemas/settings'

function isLanguage(value: unknown): value is Language {
  return value === 'tr' || value === 'en'
}

interface AppState {
  version: string | null
  language: Language
  loadVersion: () => Promise<void>
  setLanguage: (language: Language) => void
  initLanguage: () => Promise<void>
}

export const useAppStore = create<AppState>((set) => ({
  version: null,
  // İlk kare main'in belirlediği dille çizilir (TR→EN flash yok); initLanguage
  // mount sonrası DB'deki kayıtla teyit eder.
  language: window.api.app.getInitialLanguage(),
  loadVersion: async () => {
    try {
      const version = await window.api.app.getVersion()
      set({ version })
    } catch {
      set({ version: 'bilinmiyor' })
    }
  },
  setLanguage: (language) => set({ language }),
  initLanguage: async () => {
    try {
      const stored = await window.api.settings.get<unknown>('language')
      if (isLanguage(stored)) set({ language: stored })
    } catch {
      // Ayar okunamazsa varsayılan dil korunur.
    }
  }
}))
