import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { AutomationCenterApi, FilesProgress, Language } from '../shared/types/api'

const INITIAL_LANGUAGE_ARG = '--initial-language='

/**
 * Main'in `additionalArguments` ile geçirdiği başlangıç dilini okur.
 * `--initial-language=tr|en` yoksa ya da değer tanınmıyorsa 'tr' döner.
 */
export function parseInitialLanguageArg(argv: string[]): Language {
  const arg = argv.find((item) => item.startsWith(INITIAL_LANGUAGE_ARG))
  const value = arg?.slice(INITIAL_LANGUAGE_ARG.length)
  return value === 'en' ? 'en' : 'tr'
}

const api: AutomationCenterApi = {
  app: {
    getVersion: () => ipcRenderer.invoke(IPC.appGetVersion),
    getInitialLanguage: () => parseInitialLanguageArg(process.argv)
  },
  settings: {
    get: (key) => ipcRenderer.invoke(IPC.settingsGet, key),
    set: (key, value) => ipcRenderer.invoke(IPC.settingsSet, key, value),
    onLanguageChanged: (callback) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: { language: Language }): void =>
        callback(payload.language)
      ipcRenderer.on(IPC.settingsLanguageChanged, listener)
      return () => ipcRenderer.removeListener(IPC.settingsLanguageChanged, listener)
    }
  },
  safeRoots: {
    list: () => ipcRenderer.invoke(IPC.safeRootsList),
    add: (path) => ipcRenderer.invoke(IPC.safeRootsAdd, path),
    remove: (id) => ipcRenderer.invoke(IPC.safeRootsRemove, id)
  },
  profiles: {
    list: () => ipcRenderer.invoke(IPC.profilesList),
    get: (id) => ipcRenderer.invoke(IPC.profilesGet, id),
    create: (profile) => ipcRenderer.invoke(IPC.profilesCreate, profile),
    update: (id, profile) => ipcRenderer.invoke(IPC.profilesUpdate, id, profile),
    delete: (id) => ipcRenderer.invoke(IPC.profilesDelete, id),
    check: (profile) => ipcRenderer.invoke(IPC.profilesCheck, profile),
    run: (profile, options) => ipcRenderer.invoke(IPC.profilesRun, profile, options),
    pickApp: () => ipcRenderer.invoke(IPC.profilesPickApp)
  },
  pdf: {
    merge: (request) => ipcRenderer.invoke(IPC.pdfMerge, request),
    split: (request) => ipcRenderer.invoke(IPC.pdfSplit, request),
    extractPages: (request) => ipcRenderer.invoke(IPC.pdfExtractPages, request),
    reorderPages: (request) => ipcRenderer.invoke(IPC.pdfReorderPages, request),
    rotatePages: (request) => ipcRenderer.invoke(IPC.pdfRotatePages, request),
    compress: (request) => ipcRenderer.invoke(IPC.pdfCompress, request),
    imagesToPdf: (request) => ipcRenderer.invoke(IPC.pdfImagesToPdf, request),
    extractText: (request) => ipcRenderer.invoke(IPC.pdfExtractText, request),
    createDocx: (request) => ipcRenderer.invoke(IPC.pdfCreateDocx, request),
    extractDocxText: (request) => ipcRenderer.invoke(IPC.pdfExtractDocxText, request),
    inspect: (input) => ipcRenderer.invoke(IPC.pdfInspect, input),
    pickPdfFiles: () => ipcRenderer.invoke(IPC.pdfPickPdfFiles),
    pickImages: () => ipcRenderer.invoke(IPC.pdfPickImages),
    pickOutputPath: (defaultName) => ipcRenderer.invoke(IPC.pdfPickOutputPath, defaultName)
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
  },
  automations: {
    list: () => ipcRenderer.invoke(IPC.automationsList),
    get: (id) => ipcRenderer.invoke(IPC.automationsGet, id),
    create: (definition) => ipcRenderer.invoke(IPC.automationsCreate, definition),
    update: (id, definition) => ipcRenderer.invoke(IPC.automationsUpdate, id, definition),
    delete: (id) => ipcRenderer.invoke(IPC.automationsDelete, id),
    preview: (definition, variables) =>
      ipcRenderer.invoke(IPC.automationPreview, definition, variables),
    run: (definition, variables) => ipcRenderer.invoke(IPC.automationRun, definition, variables),
    cancel: (runId) => ipcRenderer.invoke(IPC.automationCancel, runId),
    answerAsk: (requestId, confirmed) =>
      ipcRenderer.invoke(IPC.automationAnswer, { requestId, confirmed }),
    onRunEvent: (callback) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: Parameters<typeof callback>[0]
      ): void => callback(payload)
      ipcRenderer.on(IPC.automationRunEvent, listener)
      return () => ipcRenderer.removeListener(IPC.automationRunEvent, listener)
    }
  },
  history: {
    listRuns: (filters) => ipcRenderer.invoke(IPC.historyListRuns, filters),
    getRun: (runId) => ipcRenderer.invoke(IPC.historyGetRun, runId),
    rerun: (runId, overrideVariables) =>
      ipcRenderer.invoke(IPC.historyRerun, { runId, overrideVariables }),
    undoOperation: (operationId) => ipcRenderer.invoke(IPC.historyUndoOperation, operationId),
    undoRun: (runId) => ipcRenderer.invoke(IPC.historyUndoRun, runId),
    listOperations: (filters) => ipcRenderer.invoke(IPC.historyListOperations, filters)
  },
  trash: {
    list: () => ipcRenderer.invoke(IPC.trashList),
    restore: (fileName) => ipcRenderer.invoke(IPC.trashRestore, fileName),
    purge: (fileName) => ipcRenderer.invoke(IPC.trashPurge, fileName),
    purgeExpired: (olderThanDays) => ipcRenderer.invoke(IPC.trashPurgeExpired, { olderThanDays })
  },
  dashboard: {
    getOverview: () => ipcRenderer.invoke(IPC.dashboardGetOverview)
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
