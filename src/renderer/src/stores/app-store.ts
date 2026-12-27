import { create } from 'zustand'

import { DEFAULT_LANGUAGE, type Language } from '../../../shared/schemas/settings'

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
  language: DEFAULT_LANGUAGE,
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
