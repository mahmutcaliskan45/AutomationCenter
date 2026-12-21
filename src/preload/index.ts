import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { AutomationCenterApi } from '../shared/types/api'

const api: AutomationCenterApi = {
  app: {
    getVersion: () => ipcRenderer.invoke(IPC.appGetVersion)
  },
  settings: {
    get: (key) => ipcRenderer.invoke(IPC.settingsGet, key),
    set: (key, value) => ipcRenderer.invoke(IPC.settingsSet, key, value)
  },
  safeRoots: {
    list: () => ipcRenderer.invoke(IPC.safeRootsList),
    add: (path) => ipcRenderer.invoke(IPC.safeRootsAdd, path),
    remove: (id) => ipcRenderer.invoke(IPC.safeRootsRemove, id)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in renderer env.d.ts)
  window.api = api
}
