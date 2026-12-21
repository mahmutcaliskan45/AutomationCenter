import {
  BrowserWindow,
  dialog,
  ipcMain,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
  type OpenDialogReturnValue
} from 'electron'
import { homedir } from 'os'
import { IPC } from '../../shared/ipc'
import {
  analyzeRequestSchema,
  copyRequestSchema,
  deepAnalyzeRequestSchema,
  findDuplicatesRequestSchema,
  createFolderRequestSchema,
  moveRequestSchema,
  renameRequestSchema,
  scanRequestSchema
} from '../../shared/schemas/fileOperations'
import type {
  DeepAnalysis,
  DryRunResult,
  DuplicateGroup,
  FileEntry,
  FileOperationReport,
  FolderAnalysis
} from '../../shared/schemas/fileOperations'
import type { IpcResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { PathGuardError } from '../infra/errors'
import { logger } from '../infra/logger'
import { isAllowed } from '../infra/pathGuard'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createFileService, type FileService, type ServiceResult } from '../services/fileService'
import { createDuplicateService } from '../services/duplicateService'
import { createFolderAnalysisService } from '../services/folderAnalysisService'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

function describeZodError(error: { issues: Array<{ message: string }> }): string {
  return error.issues.map((issue) => issue.message).join('; ')
}

function logFailure(scope: string, error: unknown): void {
  if (error instanceof PathGuardError) {
    logger.warn(`${scope} Reddedildi:`, error.message)
  } else {
    logger.error(`${scope} Hata:`, error)
  }
}

function invalidRequest<T>(
  error: { issues: Array<{ message: string }> },
  scope: string
): IpcResult<T> {
  const message = `Geçersiz istek: ${describeZodError(error)}`
  logger.warn(`${scope} ${message}`)
  return { ok: false, error: message }
}

function failure<T>(scope: string, error: unknown): IpcResult<T> {
  logFailure(scope, error)
  return { ok: false, error: errorMessage(error) }
}

function unwrapReport(result: ServiceResult<FileOperationReport>): IpcResult<FileOperationReport> {
  return result.ok ? { ok: true, data: result.results } : { ok: false, error: result.error }
}

function getService(): FileService {
  return createFileService({ operationsRepo: createOperationsRepo(getDb()) })
}

function registerFileHandlers(): void {
  ipcMain.handle(
    IPC.filesScan,
    async (_event, rawDir: unknown, rawOptions: unknown): Promise<IpcResult<FileEntry[]>> => {
      const parsed = scanRequestSchema.safeParse({ dir: rawDir, options: rawOptions })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:scan]')
      try {
        const data = await getService().scanFolder(parsed.data.dir, parsed.data.options)
        return { ok: true, data }
      } catch (error) {
        return failure('[files:scan]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesPreviewMove,
    async (
      _event,
      rawSources: unknown,
      rawTargetDir: unknown,
      rawOptions: unknown
    ): Promise<IpcResult<DryRunResult>> => {
      const parsed = moveRequestSchema.safeParse({
        sources: rawSources,
        targetDir: rawTargetDir,
        options: rawOptions
      })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:previewMove]')
      try {
        const data = await getService().previewMove(
          parsed.data.sources,
          parsed.data.targetDir,
          parsed.data.options
        )
        return { ok: true, data }
      } catch (error) {
        return failure('[files:previewMove]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesMove,
    async (
      _event,
      rawSources: unknown,
      rawTargetDir: unknown,
      rawOptions: unknown
    ): Promise<IpcResult<FileOperationReport>> => {
      const parsed = moveRequestSchema.safeParse({
        sources: rawSources,
        targetDir: rawTargetDir,
        options: rawOptions
      })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:move]')
      try {
        const result = await getService().move(
          parsed.data.sources,
          parsed.data.targetDir,
          parsed.data.options
        )
        return unwrapReport(result)
      } catch (error) {
        return failure('[files:move]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesPreviewCopy,
    async (
      _event,
      rawSources: unknown,
      rawTargetDir: unknown,
      rawOptions: unknown
    ): Promise<IpcResult<DryRunResult>> => {
      const parsed = copyRequestSchema.safeParse({
        sources: rawSources,
        targetDir: rawTargetDir,
        options: rawOptions
      })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:previewCopy]')
      try {
        const data = await getService().previewCopy(
          parsed.data.sources,
          parsed.data.targetDir,
          parsed.data.options
        )
        return { ok: true, data }
      } catch (error) {
        return failure('[files:previewCopy]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesCopy,
    async (
      _event,
      rawSources: unknown,
      rawTargetDir: unknown,
      rawOptions: unknown
    ): Promise<IpcResult<FileOperationReport>> => {
      const parsed = copyRequestSchema.safeParse({
        sources: rawSources,
        targetDir: rawTargetDir,
        options: rawOptions
      })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:copy]')
      try {
        const result = await getService().copy(
          parsed.data.sources,
          parsed.data.targetDir,
          parsed.data.options
        )
        return unwrapReport(result)
      } catch (error) {
        return failure('[files:copy]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesPreviewRename,
    async (_event, rawSources: unknown, rawPattern: unknown): Promise<IpcResult<DryRunResult>> => {
      const parsed = renameRequestSchema.safeParse({ sources: rawSources, pattern: rawPattern })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:previewRename]')
      try {
        const data = await getService().previewRename(parsed.data.sources, parsed.data.pattern)
        return { ok: true, data }
      } catch (error) {
        return failure('[files:previewRename]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesRename,
    async (
      _event,
      rawSources: unknown,
      rawPattern: unknown
    ): Promise<IpcResult<FileOperationReport>> => {
      const parsed = renameRequestSchema.safeParse({ sources: rawSources, pattern: rawPattern })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:rename]')
      try {
        const result = await getService().rename(parsed.data.sources, parsed.data.pattern)
        return unwrapReport(result)
      } catch (error) {
        return failure('[files:rename]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesCreateFolder,
    async (
      _event,
      rawParentDir: unknown,
      rawName: unknown
    ): Promise<IpcResult<{ path: string }>> => {
      const parsed = createFolderRequestSchema.safeParse({ parentDir: rawParentDir, name: rawName })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:createFolder]')
      try {
        const result = await getService().createFolder(parsed.data.parentDir, parsed.data.name)
        return result.ok
          ? { ok: true, data: { path: result.path } }
          : { ok: false, error: result.error }
      } catch (error) {
        return failure('[files:createFolder]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesAnalyze,
    async (_event, rawDir: unknown): Promise<IpcResult<FolderAnalysis>> => {
      const parsed = analyzeRequestSchema.safeParse({ dir: rawDir })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:analyze]')
      try {
        const data = await getService().analyzeFolder(parsed.data.dir)
        return { ok: true, data }
      } catch (error) {
        return failure('[files:analyze]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesFindDuplicates,
    async (
      event,
      rawRootDir: unknown,
      rawOptions: unknown
    ): Promise<IpcResult<DuplicateGroup[]>> => {
      const parsed = findDuplicatesRequestSchema.safeParse({
        rootDir: rawRootDir,
        options: rawOptions
      })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:find-duplicates]')
      try {
        const sendProgress = (processed: number, total: number): void => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(IPC.filesDuplicatesProgress, { processed, total })
          }
        }
        sendProgress(0, 0)
        const fileService = getService()
        const data = await createDuplicateService({
          scanFolder: fileService.scanFolder
        }).findDuplicates(parsed.data.rootDir, parsed.data.options, undefined, sendProgress)
        return { ok: true, data }
      } catch (error) {
        return failure('[files:find-duplicates]', error)
      }
    }
  )

  ipcMain.handle(
    IPC.filesDeepAnalyze,
    async (event, rawRootDir: unknown, rawOptions: unknown): Promise<IpcResult<DeepAnalysis>> => {
      const parsed = deepAnalyzeRequestSchema.safeParse({
        rootDir: rawRootDir,
        options: rawOptions
      })
      if (!parsed.success) return invalidRequest(parsed.error, '[files:deep-analyze]')
      try {
        const sendProgress = (processed: number, total: number): void => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(IPC.filesDeepAnalyzeProgress, { processed, total })
          }
        }
        sendProgress(0, 0)
        const fileService = getService()
        const data = await createFolderAnalysisService({
          scanFolder: fileService.scanFolder
        }).deepAnalyzeFolder(parsed.data.rootDir, parsed.data.options, sendProgress)
        return { ok: true, data }
      } catch (error) {
        return failure('[files:deep-analyze]', error)
      }
    }
  )
}

async function openDialogForEvent(
  event: IpcMainInvokeEvent,
  options: OpenDialogOptions
): Promise<OpenDialogReturnValue> {
  const win = BrowserWindow.fromWebContents(event.sender)
  return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
}

function registerDialogHandlers(): void {
  ipcMain.handle(IPC.filesPickFolder, async (event): Promise<IpcResult<string | null>> => {
    try {
      const result = await openDialogForEvent(event, {
        title: 'Klasör seç',
        defaultPath: homedir(),
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) return { ok: true, data: null }
      const selected = result.filePaths[0]
      if (!isAllowed(selected)) {
        return { ok: false, error: `Seçilen klasör izin verilen alanların dışında: ${selected}` }
      }
      return { ok: true, data: selected }
    } catch (error) {
      return failure('[files:pickFolder]', error)
    }
  })

  ipcMain.handle(IPC.filesPickFiles, async (event): Promise<IpcResult<string[] | null>> => {
    try {
      const result = await openDialogForEvent(event, {
        title: 'Dosya seç',
        defaultPath: homedir(),
        properties: ['openFile', 'multiSelections']
      })
      if (result.canceled || result.filePaths.length === 0) return { ok: true, data: null }
      const rejected = result.filePaths.find((filePath) => !isAllowed(filePath))
      if (rejected) {
        return { ok: false, error: `Seçilen dosya izin verilen alanların dışında: ${rejected}` }
      }
      return { ok: true, data: result.filePaths }
    } catch (error) {
      return failure('[files:pickFiles]', error)
    }
  })
}

export function registerFilesIpc(): void {
  registerFileHandlers()
  registerDialogHandlers()
}
