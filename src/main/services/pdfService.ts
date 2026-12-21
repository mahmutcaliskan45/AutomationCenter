import { randomUUID } from 'crypto'
import { access, mkdir, readFile, rename, stat, unlink, writeFile } from 'fs/promises'
import { basename, dirname, extname, resolve } from 'path'
import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import { PDFDocument, degrees } from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { Document, HeadingLevel, Packer, Paragraph } from 'docx'
import mammoth from 'mammoth'
import type {
  CompressRequest,
  CreateDocxRequest,
  ExtractDocxTextRequest,
  ExtractPagesRequest,
  ExtractTextRequest,
  ImagesToPdfRequest,
  MergeRequest,
  PdfInspection,
  PdfOperationResult,
  ReorderPagesRequest,
  RotatePagesRequest,
  SplitRequest
} from '../../shared/schemas/pdf'
import { parsePageRanges } from '../../shared/schemas/pdf'
import * as pathGuard from '../infra/pathGuard'
import { createUndoToken } from '../infra/undoManager'
import type { OperationsRepo } from '../repositories/operationsRepo'

const require = createRequire(__filename)
const pdfWorkerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')
// pdfjs-dist's legacy build runs under Node's fake-worker implementation in Electron main/Vitest.
// Setting workerSrc to a local file URL keeps fallback resolution deterministic without network access.
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(pdfWorkerPath).href

export interface PdfFileSystem {
  readFile: (path: string) => Promise<Buffer>
  writeFile: (path: string, data: Uint8Array | string) => Promise<void>
  rename: (from: string, to: string) => Promise<void>
  mkdir: (path: string, options: { recursive: true }) => Promise<unknown>
  stat: (path: string) => Promise<{ size: number; isFile: () => boolean }>
  access: (path: string) => Promise<void>
  unlink: (path: string) => Promise<void>
}

export interface PdfServiceDependencies {
  operationsRepo: OperationsRepo
  fs?: PdfFileSystem
  assertAllowed?: (path: string) => void
}

export interface PdfService {
  inspect: (input: string) => Promise<PdfInspection>
  mergePdfs: (request: MergeRequest) => Promise<PdfOperationResult>
  splitPdf: (request: SplitRequest) => Promise<PdfOperationResult>
  extractPages: (request: ExtractPagesRequest) => Promise<PdfOperationResult>
  reorderPages: (request: ReorderPagesRequest) => Promise<PdfOperationResult>
  rotatePages: (request: RotatePagesRequest) => Promise<PdfOperationResult>
  compressPdf: (request: CompressRequest) => Promise<PdfOperationResult>
  imagesToPdf: (request: ImagesToPdfRequest) => Promise<PdfOperationResult>
  extractText: (request: ExtractTextRequest) => Promise<PdfOperationResult>
  createDocx: (request: CreateDocxRequest) => Promise<PdfOperationResult>
  extractDocxText: (request: ExtractDocxTextRequest) => Promise<PdfOperationResult>
}

const defaultFs: PdfFileSystem = {
  readFile: async (path) => readFile(path),
  writeFile: async (path, data) => writeFile(path, data),
  rename: async (from, to) => rename(from, to),
  mkdir: async (path, options) => mkdir(path, options),
  stat: async (path) => stat(path),
  access: async (path) => access(path),
  unlink: async (path) => unlink(path)
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Bilinmeyen PDF/belge hatası'
}

function samePath(a: string, b: string): boolean {
  const left = resolve(a).replace(/[\\/]+$/, '')
  const right = resolve(b).replace(/[\\/]+$/, '')
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

function initialResult(): PdfOperationResult {
  return { ok: true, operations: [] }
}

async function exists(fs: PdfFileSystem, path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return false
    throw error
  }
}

export function createPdfService(deps: PdfServiceDependencies): PdfService {
  const fs = deps.fs ?? defaultFs
  const assertAllowed = deps.assertAllowed ?? pathGuard.assertAllowed

  function assertPath(targetPath: string): void {
    assertAllowed(targetPath)
  }

  async function readPdf(
    input: string,
    allowEncrypted = false
  ): Promise<{ bytes: Buffer; document: PDFDocument; inspection: PdfInspection }> {
    assertPath(input)
    const [bytes, fileStats] = await Promise.all([fs.readFile(input), fs.stat(input)])
    let document: PDFDocument
    try {
      document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
    } catch (error) {
      throw new Error(`PDF okunamadı veya bozuk: ${errorMessage(error)}`, { cause: error })
    }
    const inspection = {
      input,
      pageCount: document.getPageCount(),
      size: fileStats.size,
      encrypted: document.isEncrypted
    }
    if (inspection.encrypted && !allowEncrypted) {
      throw new Error(`Şifreli PDF desteklenmiyor: ${input}`)
    }
    return { bytes, document, inspection }
  }

  async function inspect(input: string): Promise<PdfInspection> {
    const { inspection } = await readPdf(input, true)
    return inspection
  }

  async function assertOutput(
    outputPath: string,
    overwrite = false,
    inputPaths: string[] = []
  ): Promise<void> {
    assertPath(outputPath)
    if (inputPaths.some((input) => samePath(input, outputPath))) {
      throw new Error('Çıktı yolu girdi dosyasıyla aynı olamaz')
    }
    if (!overwrite && (await exists(fs, outputPath))) {
      throw new Error(`Hedef zaten mevcut: ${outputPath}`)
    }
    await fs.mkdir(dirname(outputPath), { recursive: true })
  }

  async function writeAtomic(outputPath: string, data: Uint8Array | string): Promise<void> {
    const tempPath = `${outputPath}.${randomUUID()}.tmp`
    assertPath(tempPath)
    try {
      await fs.writeFile(tempPath, data)
      await fs.rename(tempPath, outputPath)
    } catch (error) {
      try {
        await fs.unlink(tempPath)
      } catch {
        // Keep the original write/rename error.
      }
      throw error
    }
  }

  function recordOutput(
    opType: string,
    sourcePath: string | null,
    outputPath: string,
    undoable = true
  ): string {
    return deps.operationsRepo.create({
      opType,
      sourcePath,
      targetPath: outputPath,
      status: 'success',
      ...(undoable
        ? {
            undoToken: createUndoToken(),
            undoPayloadJson: JSON.stringify({ createdPath: outputPath })
          }
        : {})
    })
  }

  async function savePdf(
    document: PDFDocument,
    outputPath: string,
    opType: string,
    sourcePath: string | null,
    overwrite = false,
    inputPaths: string[] = [],
    saveOptions: Parameters<PDFDocument['save']>[0] = {}
  ): Promise<{ result: PdfOperationResult; sizeAfter: number }> {
    await assertOutput(outputPath, overwrite, inputPaths)
    const bytes = await document.save(saveOptions)
    await writeAtomic(outputPath, bytes)
    const id = recordOutput(opType, sourcePath, outputPath, !overwrite)
    const result = initialResult()
    result.outputPath = outputPath
    result.pageCount = document.getPageCount()
    result.sizeAfter = bytes.byteLength
    result.operations.push({ id, opType, status: 'success', outputPath })
    return { result, sizeAfter: bytes.byteLength }
  }

  async function copyPageSet(
    sources: Array<{ document: PDFDocument; pages: number[] }>
  ): Promise<PDFDocument> {
    const output = await PDFDocument.create()
    for (const source of sources) {
      const copied = await output.copyPages(source.document, source.pages)
      for (const page of copied) output.addPage(page)
    }
    return output
  }

  async function mergePdfs(request: MergeRequest): Promise<PdfOperationResult> {
    const sources = await Promise.all(request.inputs.map((input) => readPdf(input)))
    const output = await copyPageSet(
      sources.map(({ document }) => ({
        document,
        pages: document.getPageIndices()
      }))
    )
    const saved = await savePdf(
      output,
      request.outputPath,
      'pdf_merge',
      request.inputs[0] ?? null,
      request.overwrite,
      request.inputs,
      { useObjectStreams: true }
    )
    saved.result.pageCount = sources.reduce(
      (total, source) => total + source.inspection.pageCount,
      0
    )
    saved.result.sizeBefore = sources.reduce((total, source) => total + source.inspection.size, 0)
    return saved.result
  }

  async function splitPdf(request: SplitRequest): Promise<PdfOperationResult> {
    const { document, inspection } = await readPdf(request.input)
    const pageGroups =
      request.mode === 'everyPage'
        ? document.getPageIndices().map((page) => [page])
        : (request.ranges ?? []).map((range) =>
            parsePageRanges(range, inspection.pageCount).map((page) => page - 1)
          )
    const prefix = request.prefix?.trim() || basename(request.input, extname(request.input))
    const hasControlCharacter = [...prefix].some((character) => character.charCodeAt(0) < 32)
    if (
      !prefix ||
      prefix === '.' ||
      prefix === '..' ||
      /[<>:"/\\|?*]/.test(prefix) ||
      hasControlCharacter
    ) {
      throw new Error('Çıktı dosya adı öneki geçersiz')
    }
    assertPath(request.outputDir)
    await fs.mkdir(request.outputDir, { recursive: true })
    const outputPaths = pageGroups.map((_, index) => {
      const suffix = String(index + 1).padStart(3, '0')
      return resolve(request.outputDir, `${prefix}_${suffix}.pdf`)
    })
    for (const outputPath of outputPaths)
      await assertOutput(outputPath, request.overwrite, [request.input])

    const result = initialResult()
    result.outputPaths = []
    result.pageCount = inspection.pageCount
    result.sizeBefore = inspection.size
    for (let index = 0; index < pageGroups.length; index += 1) {
      const selected = pageGroups[index]
      const output = await copyPageSet([{ document, pages: selected }])
      const saved = await savePdf(
        output,
        outputPaths[index],
        'pdf_split',
        request.input,
        request.overwrite,
        [request.input],
        { useObjectStreams: true }
      )
      result.outputPaths.push(saved.result.outputPath as string)
      result.sizeAfter = (result.sizeAfter ?? 0) + (saved.result.sizeAfter ?? 0)
      result.operations.push(...saved.result.operations)
    }
    return result
  }

  async function extractPages(request: ExtractPagesRequest): Promise<PdfOperationResult> {
    const { document, inspection } = await readPdf(request.input)
    const pages = parsePageRanges(request.pages, inspection.pageCount).map((page) => page - 1)
    const output = await copyPageSet([{ document, pages }])
    const { result } = await savePdf(
      output,
      request.outputPath,
      'pdf_extract_pages',
      request.input,
      request.overwrite,
      [request.input],
      { useObjectStreams: true }
    )
    result.sizeBefore = inspection.size
    return result
  }

  async function reorderPages(request: ReorderPagesRequest): Promise<PdfOperationResult> {
    const { document, inspection } = await readPdf(request.input)
    const indices = request.order.map((page) => page - 1)
    if (
      indices.length !== inspection.pageCount ||
      new Set(indices).size !== inspection.pageCount ||
      indices.some((page) => page < 0 || page >= inspection.pageCount)
    ) {
      throw new Error('Sayfa sırası, her sayfayı tam bir kez içeren bir permütasyon olmalıdır')
    }
    const output = await copyPageSet([{ document, pages: indices }])
    const { result } = await savePdf(
      output,
      request.outputPath,
      'pdf_reorder_pages',
      request.input,
      request.overwrite,
      [request.input],
      { useObjectStreams: true }
    )
    result.sizeBefore = inspection.size
    return result
  }

  async function rotatePages(request: RotatePagesRequest): Promise<PdfOperationResult> {
    const { document, inspection } = await readPdf(request.input)
    const pages = parsePageRanges(request.pages, inspection.pageCount)
    for (const pageNumber of pages) {
      const page = document.getPage(pageNumber - 1)
      const current = page.getRotation().angle
      page.setRotation(degrees((((current + request.degrees) % 360) + 360) % 360))
    }
    const { result } = await savePdf(
      document,
      request.outputPath,
      'pdf_rotate_pages',
      request.input,
      request.overwrite,
      [request.input],
      { useObjectStreams: true }
    )
    result.sizeBefore = inspection.size
    return result
  }

  async function compressPdf(request: CompressRequest): Promise<PdfOperationResult> {
    const { document, inspection } = await readPdf(request.input)
    document.setTitle('')
    document.setAuthor('')
    document.setSubject('')
    document.setKeywords([])
    document.setCreator('')
    document.setProducer('AutomationCenter')
    document.setCreationDate(new Date(0))
    document.setModificationDate(new Date(0))
    const { result, sizeAfter } = await savePdf(
      document,
      request.outputPath,
      'pdf_compress',
      request.input,
      request.overwrite,
      [request.input],
      { useObjectStreams: true }
    )
    result.sizeBefore = inspection.size
    result.sizeAfter = sizeAfter
    return result
  }

  async function imagesToPdf(request: ImagesToPdfRequest): Promise<PdfOperationResult> {
    const output = await PDFDocument.create()
    const pageSize = request.pageSize ?? 'fit'
    for (const imagePath of request.images) {
      assertPath(imagePath)
      const bytes = await fs.readFile(imagePath)
      await fs.stat(imagePath)
      const ext = extname(imagePath).toLowerCase()
      let image:
        Awaited<ReturnType<PDFDocument['embedJpg']>> | Awaited<ReturnType<PDFDocument['embedPng']>>
      if (ext === '.jpg' || ext === '.jpeg') image = await output.embedJpg(bytes)
      else if (ext === '.png') image = await output.embedPng(bytes)
      else throw new Error(`Yalnızca PNG/JPG görseller desteklenir: ${imagePath}`)

      const naturalWidth = image.width
      const naturalHeight = image.height
      let width = naturalWidth
      let height = naturalHeight
      if (pageSize !== 'fit') {
        const box = pageSize === 'a4' ? [595.28, 841.89] : [612, 792]
        const scale = Math.min(box[0] / naturalWidth, box[1] / naturalHeight)
        width = naturalWidth * scale
        height = naturalHeight * scale
        const page = output.addPage(box as [number, number])
        page.drawImage(image, { x: (box[0] - width) / 2, y: (box[1] - height) / 2, width, height })
      } else {
        const page = output.addPage([width, height])
        page.drawImage(image, { x: 0, y: 0, width, height })
      }
    }
    const { result } = await savePdf(
      output,
      request.outputPath,
      'pdf_images_to_pdf',
      request.images[0] ?? null,
      false,
      request.images,
      { useObjectStreams: true }
    )
    return result
  }

  async function extractText(request: ExtractTextRequest): Promise<PdfOperationResult> {
    const { bytes, inspection } = await readPdf(request.input)
    let loadingTask: ReturnType<typeof pdfjs.getDocument> | undefined
    try {
      loadingTask = pdfjs.getDocument({
        data: new Uint8Array(bytes),
        useSystemFonts: true
      })
      const pdf = await loadingTask.promise
      const textByPage: string[] = []
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber)
        const content = await page.getTextContent()
        textByPage.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
        page.cleanup()
      }
      const text = textByPage.join('\n\n')
      const result = initialResult()
      result.text = text
      result.textLength = text.length
      result.pageCount = inspection.pageCount
      result.sizeBefore = inspection.size
      if (request.outputPath) {
        if (samePath(request.input, request.outputPath))
          throw new Error('Çıktı yolu girdi dosyasıyla aynı olamaz')
        await assertOutput(request.outputPath)
        await writeAtomic(request.outputPath, text)
        const id = recordOutput('pdf_extract_text', request.input, request.outputPath)
        result.outputPath = request.outputPath
        result.sizeAfter = Buffer.byteLength(text, 'utf8')
        result.operations.push({
          id,
          opType: 'pdf_extract_text',
          status: 'success',
          outputPath: request.outputPath
        })
      }
      await loadingTask.destroy()
      return result
    } catch (error) {
      await loadingTask?.destroy().catch(() => undefined)
      throw new Error(`PDF metni çıkarılamadı: ${errorMessage(error)}`, { cause: error })
    }
  }

  async function createDocx(request: CreateDocxRequest): Promise<PdfOperationResult> {
    assertPath(request.outputPath)
    await assertOutput(request.outputPath, false)
    const children: Paragraph[] = []
    if (request.title?.trim())
      children.push(new Paragraph({ text: request.title.trim(), heading: HeadingLevel.TITLE }))
    for (const paragraph of request.paragraphs) children.push(new Paragraph({ text: paragraph }))
    const document = new Document({ sections: [{ properties: {}, children }] })
    const bytes = await Packer.toBuffer(document)
    await writeAtomic(request.outputPath, bytes)
    const id = recordOutput('docx_create', null, request.outputPath)
    const result = initialResult()
    result.outputPath = request.outputPath
    result.sizeAfter = bytes.byteLength
    result.operations.push({
      id,
      opType: 'docx_create',
      status: 'success',
      outputPath: request.outputPath
    })
    return result
  }

  async function extractDocxText(request: ExtractDocxTextRequest): Promise<PdfOperationResult> {
    assertPath(request.input)
    const [bytes, fileStats] = await Promise.all([
      fs.readFile(request.input),
      fs.stat(request.input)
    ])
    let text: string
    try {
      const extracted = await mammoth.extractRawText({ buffer: bytes })
      text = extracted.value
    } catch (error) {
      throw new Error(`Word belgesi okunamadı: ${errorMessage(error)}`, { cause: error })
    }
    const result = initialResult()
    result.text = text
    result.textLength = text.length
    result.sizeBefore = fileStats.size
    if (request.outputPath) {
      if (samePath(request.input, request.outputPath))
        throw new Error('Çıktı yolu girdi dosyasıyla aynı olamaz')
      await assertOutput(request.outputPath)
      await writeAtomic(request.outputPath, text)
      const id = recordOutput('docx_extract_text', request.input, request.outputPath)
      result.outputPath = request.outputPath
      result.sizeAfter = Buffer.byteLength(text, 'utf8')
      result.operations.push({
        id,
        opType: 'docx_extract_text',
        status: 'success',
        outputPath: request.outputPath
      })
    }
    return result
  }

  return {
    inspect,
    mergePdfs,
    splitPdf,
    extractPages,
    reorderPages,
    rotatePages,
    compressPdf,
    imagesToPdf,
    extractText,
    createDocx,
    extractDocxText
  }
}
