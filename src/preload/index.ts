import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { AutomationCenterApi, FilesProgress } from '../shared/types/api'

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
  },
  files: {
    scan: (dir, options) => ipcRenderer.invoke(IPC.filesScan, dir, options),
    previewMove: (sources, targetDir, options) =>
      ipcRenderer.invoke(IPC.filesPreviewMove, sources, targetDir, options),
    move: (sources, targetDir, options) =>
      ipcRenderer.invoke(IPC.filesMove, sources, targetDir, options),
    previewCopy: (sources, targetDir, options) =>
      ipcRenderer.invoke(IPC.filesPreviewCopy, sources, targetDir, options),
    copy: (sources, targetDir, options) =>
      ipcRenderer.invoke(IPC.filesCopy, sources, targetDir, options),
    previewRename: (sources, pattern) =>
      ipcRenderer.invoke(IPC.filesPreviewRename, sources, pattern),
    rename: (sources, pattern) => ipcRenderer.invoke(IPC.filesRename, sources, pattern),
    createFolder: (parentDir, name) => ipcRenderer.invoke(IPC.filesCreateFolder, parentDir, name),
    analyze: (dir) => ipcRenderer.invoke(IPC.filesAnalyze, dir),
    findDuplicates: (rootDir, options) =>
      ipcRenderer.invoke(IPC.filesFindDuplicates, rootDir, options),
    deepAnalyze: (rootDir, options) => ipcRenderer.invoke(IPC.filesDeepAnalyze, rootDir, options),
    onDuplicatesProgress: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, progress: FilesProgress): void =>
        callback(progress)
      ipcRenderer.on(IPC.filesDuplicatesProgress, listener)
      return () => ipcRenderer.removeListener(IPC.filesDuplicatesProgress, listener)
    },
    onDeepAnalyzeProgress: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, progress: FilesProgress): void =>
        callback(progress)
      ipcRenderer.on(IPC.filesDeepAnalyzeProgress, listener)
      return () => ipcRenderer.removeListener(IPC.filesDeepAnalyzeProgress, listener)
    },
    pickFolder: () => ipcRenderer.invoke(IPC.filesPickFolder),
    pickFiles: () => ipcRenderer.invoke(IPC.filesPickFiles)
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
