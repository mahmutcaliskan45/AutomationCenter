import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { homedir } from 'os'
import { extname, join } from 'path'
import { IPC } from '../../shared/ipc'
import { z } from 'zod'
import {
  compressRequestSchema,
  createDocxRequestSchema,
  extractDocxTextRequestSchema,
  extractPagesRequestSchema,
  extractTextRequestSchema,
  imagesToPdfRequestSchema,
  mergeRequestSchema,
  pdfInspectRequestSchema,
  pdfPickOutputPathRequestSchema,
  reorderPagesRequestSchema,
  rotatePagesRequestSchema,
  splitRequestSchema
} from '../../shared/schemas/pdf'
import type { PdfInspection, PdfOperationResult } from '../../shared/schemas/pdf'
import type { IpcResult } from '../../shared/types/api'
import { getDb } from '../db/client'
import { PathGuardError } from '../infra/errors'
import { logger } from '../infra/logger'
import { assertAllowed, isAllowed } from '../infra/pathGuard'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createPdfService } from '../services/pdfService'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen hata'
}

function getService(): ReturnType<typeof createPdfService> {
  return createPdfService({ operationsRepo: createOperationsRepo(getDb()) })
}

function registerOperation<TSchema extends z.ZodType>(
  channel: (typeof IPC)[keyof typeof IPC],
  schema: TSchema,
  scope: string,
  operation: (request: z.infer<TSchema>) => Promise<PdfOperationResult>
): void {
  ipcMain.handle(channel, async (_event, raw: unknown): Promise<IpcResult<PdfOperationResult>> => {
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      const message = parsed.error.issues
        .map((issue: { message: string }) => issue.message)
        .join('; ')
      return { ok: false, error: `Geçersiz istek: ${message}` }
    }
    try {
      return { ok: true, data: await operation(parsed.data) }
    } catch (error) {
      if (error instanceof PathGuardError) logger.warn(`${scope} Reddedildi:`, error.message)
      else logger.error(`${scope} Hata:`, error)
      return { ok: false, error: errorMessage(error) }
    }
  })
}

async function openDialog(
  event: IpcMainInvokeEvent,
  options: Electron.OpenDialogOptions
): Promise<Electron.OpenDialogReturnValue> {
  const win = BrowserWindow.fromWebContents(event.sender)
  return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
}

function registerPickers(): void {
  ipcMain.handle(IPC.pdfPickPdfFiles, async (event): Promise<IpcResult<string[] | null>> => {
    try {
      const result = await openDialog(event, {
        title: 'PDF dosyalarını seç',
        defaultPath: homedir(),
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
      })
      if (result.canceled || result.filePaths.length === 0) return { ok: true, data: null }
      const rejected = result.filePaths.find((path) => !isAllowed(path))
      if (rejected) return { ok: false, error: `Yasak yola erişim reddedildi: ${rejected}` }
      return { ok: true, data: result.filePaths }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  })

  ipcMain.handle(IPC.pdfPickImages, async (event): Promise<IpcResult<string[] | null>> => {
    try {
      const result = await openDialog(event, {
        title: 'PNG/JPG görsellerini seç',
        defaultPath: homedir(),
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'Görseller', extensions: ['png', 'jpg', 'jpeg'] }]
      })
      if (result.canceled || result.filePaths.length === 0) return { ok: true, data: null }
      const rejected = result.filePaths.find((path) => !isAllowed(path))
      if (rejected) return { ok: false, error: `Yasak yola erişim reddedildi: ${rejected}` }
      return { ok: true, data: result.filePaths }
    } catch (error) {
      return { ok: false, error: errorMessage(error) }
    }
  })

  ipcMain.handle(
    IPC.pdfPickOutputPath,
    async (event, rawDefaultName: unknown): Promise<IpcResult<string | null>> => {
      const parsed = pdfPickOutputPathRequestSchema.safeParse({ defaultName: rawDefaultName })
      if (!parsed.success) {
        return {
          ok: false,
          error: `Geçersiz istek: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`
        }
      }
      try {
        const extension = extname(parsed.data.defaultName ?? 'cikti.pdf')
          .slice(1)
          .toLowerCase()
        const filter =
          extension === 'docx'
            ? { name: 'Word', extensions: ['docx'] }
            : extension === 'txt'
              ? { name: 'Metin', extensions: ['txt'] }
              : { name: 'PDF', extensions: ['pdf'] }
        const options = {
          title: 'Çıktı dosyasını kaydet',
          defaultPath: parsed.data.defaultName
            ? join(homedir(), parsed.data.defaultName)
            : homedir(),
          filters: [filter, { name: 'Tüm dosyalar', extensions: ['*'] }]
        }
        const win = BrowserWindow.fromWebContents(event.sender)
        const result = win
          ? await dialog.showSaveDialog(win, options)
          : await dialog.showSaveDialog(options)
        if (result.canceled || !result.filePath) return { ok: true, data: null }
        assertAllowed(result.filePath)
        return { ok: true, data: result.filePath }
      } catch (error) {
        if (error instanceof PathGuardError)
          logger.warn('[pdf:pick-output-path] Reddedildi:', error.message)
        else logger.error('[pdf:pick-output-path] Hata:', error)
        return { ok: false, error: errorMessage(error) }
      }
    }
  )
}

export function registerPdfIpc(): void {
  registerOperation(IPC.pdfMerge, mergeRequestSchema, '[pdf:merge]', (request) =>
    getService().mergePdfs(request)
  )
  registerOperation(IPC.pdfSplit, splitRequestSchema, '[pdf:split]', (request) =>
    getService().splitPdf(request)
  )
  registerOperation(
    IPC.pdfExtractPages,
    extractPagesRequestSchema,
    '[pdf:extract-pages]',
    (request) => getService().extractPages(request)
  )
  registerOperation(
    IPC.pdfReorderPages,
    reorderPagesRequestSchema,
    '[pdf:reorder-pages]',
    (request) => getService().reorderPages(request)
  )
  registerOperation(IPC.pdfRotatePages, rotatePagesRequestSchema, '[pdf:rotate-pages]', (request) =>
    getService().rotatePages(request)
  )
  registerOperation(IPC.pdfCompress, compressRequestSchema, '[pdf:compress]', (request) =>
    getService().compressPdf(request)
  )
  registerOperation(
    IPC.pdfImagesToPdf,
    imagesToPdfRequestSchema,
    '[pdf:images-to-pdf]',
    (request) => getService().imagesToPdf(request)
  )
  registerOperation(IPC.pdfExtractText, extractTextRequestSchema, '[pdf:extract-text]', (request) =>
    getService().extractText(request)
  )
  registerOperation(IPC.pdfCreateDocx, createDocxRequestSchema, '[pdf:create-docx]', (request) =>
    getService().createDocx(request)
  )
  registerOperation(
    IPC.pdfExtractDocxText,
    extractDocxTextRequestSchema,
    '[pdf:extract-docx-text]',
    (request) => getService().extractDocxText(request)
  )

  ipcMain.handle(
    IPC.pdfInspect,
    async (_event, rawInput: unknown): Promise<IpcResult<PdfInspection>> => {
      const parsed = pdfInspectRequestSchema.safeParse({ input: rawInput })
      if (!parsed.success) {
        return {
          ok: false,
          error: `Geçersiz istek: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`
        }
      }
      try {
        return { ok: true, data: await getService().inspect(parsed.data.input) }
      } catch (error) {
        if (error instanceof PathGuardError) logger.warn('[pdf:inspect] Reddedildi:', error.message)
        else logger.error('[pdf:inspect] Hata:', error)
        return { ok: false, error: errorMessage(error) }
      }
    }
  )

  registerPickers()
}
