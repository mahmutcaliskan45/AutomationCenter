import { create } from 'zustand'

interface AppState {
  version: string | null
  loadVersion: () => Promise<void>
}

export const useAppStore = create<AppState>((set) => ({
  version: null,
  loadVersion: async () => {
    try {
      const version = await window.api.app.getVersion()
      set({ version })
    } catch {
      set({ version: 'bilinmiyor' })
    }
  }
}))
