import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { createDb, type DbHandle } from '../db/client'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createOperationsRepo, type OperationsRepo } from '../repositories/operationsRepo'
import { createPdfService, type PdfService } from '../services/pdfService'

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64'
)
const ONE_PIXEL_JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAABAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=',
  'base64'
)

describe('pdfService', () => {
  let root: string
  let dbHandle: DbHandle
  let operationsRepo: OperationsRepo
  let service: PdfService

  async function makePdf(name: string, pageLabels: string[]): Promise<string> {
    const document = await PDFDocument.create()
    const font = await document.embedFont(StandardFonts.Helvetica)
    for (const label of pageLabels) {
      const page = document.addPage([300, 400])
      page.drawText(label, { x: 30, y: 330, size: 18, font })
    }
    const path = join(root, name)
    writeFileSync(path, await document.save())
    return path
  }

  function writeText(name: string, value: string): string {
    const path = join(root, name)
    writeFileSync(path, value)
    return path
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-pdf-'))
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
    dbHandle = createDb(':memory:')
    operationsRepo = createOperationsRepo(dbHandle.db)
    service = createPdfService({ operationsRepo })
  })

  afterEach(() => {
    resetPathGuard()
    dbHandle.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('inspect sayfa sayısı, boyut ve şifreleme durumunu döndürür', async () => {
    const input = await makePdf('inspect.pdf', ['one', 'two'])
    expect(await service.inspect(input)).toMatchObject({
      pageCount: 2,
      size: statSync(input).size,
      encrypted: false
    })
  })

  it('2 PDF birleştirir, sayfa sırasını korur ve işlem kaydeder', async () => {
    const first = await makePdf('first.pdf', ['FIRST'])
    const second = await makePdf('second.pdf', ['SECOND', 'THIRD'])
    const outputPath = join(root, 'merged.pdf')
    const result = await service.mergePdfs({ inputs: [first, second], outputPath })
    expect(result).toMatchObject({ ok: true, pageCount: 3, outputPath })
    const text = await service.extractText({ input: outputPath })
    expect(text.text).toContain('FIRST')
    expect(text.text).toContain('SECOND')
    expect(text.text?.indexOf('FIRST')).toBeLessThan(text.text?.indexOf('SECOND') ?? -1)
    expect(result.operations).toHaveLength(1)
  })

  it('ranges modunda birden fazla PDF çıkarır', async () => {
    const input = await makePdf('ranges.pdf', ['ONE', 'TWO', 'THREE'])
    const result = await service.splitPdf({
      input,
      mode: 'ranges',
      ranges: ['1-2', '3'],
      outputDir: root,
      prefix: 'part'
    })
    expect(result.outputPaths).toHaveLength(2)
    expect(result.operations).toHaveLength(2)
    expect((await service.inspect(result.outputPaths?.[0] ?? '')).pageCount).toBe(2)
    expect((await service.inspect(result.outputPaths?.[1] ?? '')).pageCount).toBe(1)
  })

  it('everyPage modunda her sayfayı ayrı PDF olarak çıkarır', async () => {
    const input = await makePdf('every.pdf', ['ONE', 'TWO', 'THREE'])
    const result = await service.splitPdf({
      input,
      mode: 'everyPage',
      outputDir: root,
      prefix: 'page'
    })
    expect(result.outputPaths).toHaveLength(3)
    expect(
      await Promise.all(
        (result.outputPaths ?? []).map(async (path) => (await service.inspect(path)).pageCount)
      )
    ).toEqual([1, 1, 1])
  })

  it('sayfa çıkarma belirtilen sayfaların sırasını korur', async () => {
    const input = await makePdf('extract.pdf', ['ONE', 'TWO', 'THREE'])
    const outputPath = join(root, 'extracted.pdf')
    const result = await service.extractPages({ input, pages: '1,3', outputPath })
    expect(result.pageCount).toBe(2)
    expect((await service.extractText({ input: outputPath })).text).toContain('THREE')
  })

  it('sayfaları verilen permütasyona göre sıralar', async () => {
    const input = await makePdf('reorder.pdf', ['ONE', 'TWO', 'THREE'])
    const outputPath = join(root, 'reordered.pdf')
    await service.reorderPages({ input, order: [3, 1, 2], outputPath })
    const text = (await service.extractText({ input: outputPath })).text ?? ''
    expect(text.indexOf('THREE')).toBeLessThan(text.indexOf('ONE'))
    expect(text.indexOf('ONE')).toBeLessThan(text.indexOf('TWO'))
  })

  it('eksik veya tekrarlı sıra listesi permütasyon değilse hata verir', async () => {
    const input = await makePdf('bad-order.pdf', ['ONE', 'TWO', 'THREE'])
    await expect(
      service.reorderPages({ input, order: [1, 1, 3], outputPath: join(root, 'bad.pdf') })
    ).rejects.toThrow('permütasyon')
    await expect(
      service.reorderPages({ input, order: [1, 2], outputPath: join(root, 'bad2.pdf') })
    ).rejects.toThrow('permütasyon')
  })

  it('seçili sayfaları döndürür ve diğer sayfaları korur', async () => {
    const input = await makePdf('rotate.pdf', ['ONE', 'TWO'])
    const outputPath = join(root, 'rotated.pdf')
    await service.rotatePages({ input, pages: '2', degrees: 90, outputPath })
    const document = await PDFDocument.load(readFileSync(outputPath))
    expect(document.getPage(0).getRotation().angle).toBe(0)
    expect(document.getPage(1).getRotation().angle).toBe(90)
  })

  it('compress geçerli PDF ve önce/sonra boyut bilgisini döndürür', async () => {
    const input = await makePdf('compress.pdf', ['COMPRESS ME'])
    const result = await service.compressPdf({ input, outputPath: join(root, 'compressed.pdf') })
    expect(result.sizeBefore).toBeGreaterThan(0)
    expect(result.sizeAfter).toBeGreaterThan(0)
    expect(result.pageCount).toBe(1)
  })

  it('PNG ve JPG görsellerinden birer sayfa PDF oluşturur', async () => {
    const png = join(root, 'pixel.png')
    const jpg = join(root, 'pixel.jpg')
    writeFileSync(png, ONE_PIXEL_PNG)
    writeFileSync(jpg, ONE_PIXEL_JPG)
    const outputPath = join(root, 'images.pdf')
    const result = await service.imagesToPdf({ images: [png, jpg], outputPath, pageSize: 'a4' })
    expect(result.pageCount).toBe(2)
    expect((await service.inspect(outputPath)).pageCount).toBe(2)
  })

  it('PDF metnini çıkarır ve istenirse atomik .txt çıktısı yazar', async () => {
    const input = await makePdf('text.pdf', ['KNOWN PDF TEXT'])
    const outputPath = join(root, 'text.txt')
    const result = await service.extractText({ input, outputPath })
    expect(result.text).toContain('KNOWN PDF TEXT')
    expect(result.textLength).toBeGreaterThan(0)
    expect(readFileSync(outputPath, 'utf8')).toContain('KNOWN PDF TEXT')
    expect(result.operations).toHaveLength(1)
  })

  it('PDF metnini dosya oluşturmadan döndürebilir', async () => {
    const input = await makePdf('screen-text.pdf', ['VISIBLE TEXT'])
    const result = await service.extractText({ input })
    expect(result.text).toContain('VISIBLE TEXT')
    expect(result.outputPath).toBeUndefined()
    expect(result.operations).toHaveLength(0)
  })

  it('DOCX oluşturur ve Mammoth ile metin round-trip yapar', async () => {
    const outputPath = join(root, 'created.docx')
    const created = await service.createDocx({
      outputPath,
      title: 'Belge Başlığı',
      paragraphs: ['İlk paragraf', 'İkinci paragraf']
    })
    expect(existsSync(outputPath)).toBe(true)
    expect(created.sizeAfter).toBeGreaterThan(0)
    const extracted = await service.extractDocxText({ input: outputPath })
    expect(extracted.text).toContain('Belge Başlığı')
    expect(extracted.text).toContain('İlk paragraf')
    expect(extracted.text).toContain('İkinci paragraf')
  })

  it('DOCX metnini isteğe bağlı olarak atomik dosyaya yazar', async () => {
    const docxPath = join(root, 'source.docx')
    await service.createDocx({ outputPath: docxPath, paragraphs: ['Yazılacak metin'] })
    const txtPath = join(root, 'docx.txt')
    const result = await service.extractDocxText({ input: docxPath, outputPath: txtPath })
    expect(readFileSync(txtPath, 'utf8')).toContain('Yazılacak metin')
    expect(result.outputPath).toBe(txtPath)
  })

  it('overwrite false iken mevcut hedefe yazmaz', async () => {
    const input = await makePdf('no-overwrite-input.pdf', ['NEW'])
    const output = writeText('existing.pdf', 'keep this')
    await expect(service.compressPdf({ input, outputPath: output })).rejects.toThrow(
      'Hedef zaten mevcut'
    )
    expect(readFileSync(output, 'utf8')).toBe('keep this')
  })

  it('overwrite true iken hedefi yenisiyle değiştirir', async () => {
    const input = await makePdf('overwrite-input.pdf', ['REPLACEMENT'])
    const output = writeText('overwrite.pdf', 'old contents')
    const result = await service.compressPdf({ input, outputPath: output, overwrite: true })
    expect(result.outputPath).toBe(output)
    expect((await service.inspect(output)).pageCount).toBe(1)
  })

  it('yasak yoldaki girdiyi FORBIDDEN_PATH ile reddeder', async () => {
    await expect(service.inspect('C:\\Windows\\forbidden.pdf')).rejects.toMatchObject({
      code: 'FORBIDDEN_PATH'
    })
  })

  it('yasak yoldaki çıktıyı FORBIDDEN_PATH ile reddeder', async () => {
    const input = await makePdf('safe-input.pdf', ['SAFE'])
    await expect(
      service.compressPdf({ input, outputPath: 'C:\\Windows\\forbidden.pdf' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_PATH' })
  })

  it('çıktı yolunun girdiyle aynı olmasına izin vermez', async () => {
    const input = await makePdf('same.pdf', ['ORIGINAL'])
    await expect(
      service.compressPdf({ input, outputPath: input, overwrite: true })
    ).rejects.toThrow('girdi dosyasıyla aynı')
    expect((await service.inspect(input)).pageCount).toBe(1)
  })

  it('bozuk PDF için anlaşılır hata verir ve yarım tmp bırakmaz', async () => {
    const input = writeText('broken.pdf', 'not a pdf')
    await expect(
      service.compressPdf({ input, outputPath: join(root, 'broken-output.pdf') })
    ).rejects.toThrow('PDF okunamadı veya bozuk')
    expect(readdirSync(root).filter((name) => name.endsWith('.tmp'))).toEqual([])
  })

  it('başarılı çıktı için operations kaydı ve createdPath undo payload üretir', async () => {
    const input = await makePdf('operation.pdf', ['OP'])
    const outputPath = join(root, 'operation-output.pdf')
    const result = await service.compressPdf({ input, outputPath })
    const record = operationsRepo.listRecent(1)[0]
    expect(result.operations[0]?.id).toBe(record.id)
    expect(record.opType).toBe('pdf_compress')
    expect(record.targetPath).toBe(outputPath)
    expect(record.undoToken).toBeTruthy()
    expect(record.undoStatus).toBe('available')
    expect(JSON.parse(record.undoPayloadJson ?? '{}')).toEqual({ createdPath: outputPath })
  })

  it('mevcut çıktı overwrite edilince güvenli undo token üretmez', async () => {
    const input = await makePdf('overwrite-operation.pdf', ['NEW'])
    const outputPath = writeText('overwrite-output.pdf', 'existing')
    await service.compressPdf({ input, outputPath, overwrite: true })
    const record = operationsRepo.listRecent(1)[0]
    expect(record).toMatchObject({ undoToken: null, undoStatus: null, undoPayloadJson: null })
  })

  it('split overwrite false iken önceden var olan çıktı üretmez', async () => {
    const input = await makePdf('split-exists.pdf', ['ONE'])
    const output = writeText('part_001.pdf', 'existing')
    await expect(
      service.splitPdf({ input, mode: 'everyPage', outputDir: root, prefix: 'part' })
    ).rejects.toThrow('Hedef zaten mevcut')
    expect(readFileSync(output, 'utf8')).toBe('existing')
  })

  it('girdi dosyasını hiçbir PDF işleminde değiştirmez', async () => {
    const input = await makePdf('immutable.pdf', ['ORIGINAL'])
    const original = readFileSync(input)
    await service.compressPdf({ input, outputPath: join(root, 'immutable-output.pdf') })
    expect(readFileSync(input).equals(original)).toBe(true)
  })

  it('fit boyutunda görsel boyutlarına göre sayfa üretir', async () => {
    const png = join(root, 'fit.png')
    writeFileSync(png, ONE_PIXEL_PNG)
    const result = await service.imagesToPdf({ images: [png], outputPath: join(root, 'fit.pdf') })
    expect(result.pageCount).toBe(1)
  })

  it('sayfa aralığı PDF sayfa sayısını aştığında dosya üretmez', async () => {
    const input = await makePdf('out-of-range.pdf', ['ONE', 'TWO'])
    const output = join(root, 'out-of-range-output.pdf')
    await expect(service.extractPages({ input, pages: '1-3', outputPath: output })).rejects.toThrow(
      'aşıyor'
    )
    expect(existsSync(output)).toBe(false)
  })
})
