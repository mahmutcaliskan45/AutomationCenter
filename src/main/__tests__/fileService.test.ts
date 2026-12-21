import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'fs'
import { homedir, tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { PathGuardError } from '../infra/errors'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { applyUndo, type UndoPayload } from '../infra/undoManager'
import { createOperationsRepo, type OperationsRepo } from '../repositories/operationsRepo'
import { createFileService, type FileService } from '../services/fileService'

const NO_OVERWRITE = { overwrite: 'skip', createTargetIfMissing: false } as const
const COPY_PRESERVE = {
  overwrite: 'skip',
  createTargetIfMissing: false,
  preserveTimestamps: true
} as const

describe('fileService', () => {
  let root: string
  let workDir: string
  let targetDir: string
  let dbHandle: DbHandle
  let operationsRepo: OperationsRepo
  let service: FileService

  function writeIn(dir: string, name: string, content: string): string {
    const filePath = join(dir, name)
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, content)
    return filePath
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-files-'))
    workDir = join(root, 'work')
    targetDir = join(root, 'target')
    mkdirSync(workDir, { recursive: true })
    mkdirSync(targetDir, { recursive: true })
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
    dbHandle = createDb(':memory:')
    operationsRepo = createOperationsRepo(dbHandle.db)
    service = createFileService({ operationsRepo })
  })

  afterEach(() => {
    resetPathGuard()
    dbHandle.close()
    rmSync(root, { recursive: true, force: true })
  })

  describe('scanFolder', () => {
    beforeEach(() => {
      writeIn(workDir, 'a.txt', 'a')
      writeIn(workDir, 'b.PDF', 'bb')
      writeIn(join(workDir, 'sub'), 'c.txt', 'ccc')
      mkdirSync(join(workDir, 'bos'))
    })

    it('recursive=false yalnızca üst düzey dosya ve klasörleri döndürür', async () => {
      const entries = await service.scanFolder(workDir, { recursive: false })
      expect(entries.map((entry) => entry.name)).toEqual(['bos', 'sub', 'a.txt', 'b.PDF'])
      const sub = entries.find((entry) => entry.name === 'sub')
      expect(sub).toMatchObject({ isDirectory: true, ext: '', size: 0 })
      expect(typeof sub?.modifiedAt).toBe('number')
      expect(entries.find((entry) => entry.name === 'b.PDF')).toMatchObject({
        ext: 'pdf',
        isDirectory: false,
        size: 2
      })
    })

    it('recursive=true alt klasörlerdeki dosyaları da döndürür', async () => {
      const entries = await service.scanFolder(workDir, { recursive: true })
      expect(entries.map((entry) => entry.name)).toEqual(['bos', 'sub', 'a.txt', 'b.PDF', 'c.txt'])
      expect(entries.find((entry) => entry.name === 'c.txt')?.path).toBe(
        join(workDir, 'sub', 'c.txt')
      )
    })

    it('uzantı filtresi (büyük/küçük harf duyarsız) klasörleri dışarıda bırakır', async () => {
      const entries = await service.scanFolder(workDir, {
        recursive: true,
        filter: { extensions: ['.TXT'] }
      })
      expect(entries.map((entry) => entry.name)).toEqual(['a.txt', 'c.txt'])
    })

    it('isim filtresi büyük/küçük harf duyarsız çalışır ve klasörleri korur', async () => {
      const entries = await service.scanFolder(workDir, {
        recursive: false,
        filter: { nameContains: 'B' }
      })
      expect(entries.map((entry) => entry.name)).toEqual(['bos', 'sub', 'b.PDF'])
    })

    it('boyut filtresi uygular', async () => {
      writeIn(workDir, 'big.txt', 'x'.repeat(100))
      const entries = await service.scanFolder(workDir, {
        recursive: false,
        filter: { minSizeBytes: 50, maxSizeBytes: 200 }
      })
      expect(entries.map((entry) => entry.name)).toEqual(['big.txt'])
    })

    it('tarih filtresi uygular', async () => {
      const oldDate = new Date('2020-01-01T00:00:00Z')
      const midDate = new Date('2024-06-01T00:00:00Z')
      const newDate = new Date('2026-01-01T00:00:00Z')
      const oldFile = join(workDir, 'eski.txt')
      const midFile = join(workDir, 'orta.txt')
      const newFile = join(workDir, 'yeni.txt')
      writeFileSync(oldFile, '1')
      writeFileSync(midFile, '2')
      writeFileSync(newFile, '3')
      utimesSync(oldFile, oldDate, oldDate)
      utimesSync(midFile, midDate, midDate)
      utimesSync(newFile, newDate, newDate)

      const entries = await service.scanFolder(workDir, {
        recursive: false,
        filter: {
          modifiedAfter: Date.parse('2024-01-01T00:00:00Z'),
          modifiedBefore: Date.parse('2024-12-31T23:59:59Z')
        }
      })
      expect(entries.map((entry) => entry.name)).toEqual(['orta.txt'])
    })

    it('var olmayan klasörde hata fırlatır', async () => {
      await expect(service.scanFolder(join(workDir, 'yok'))).rejects.toThrow(/bulunamadı/)
    })
  })

  describe('previewMove', () => {
    it('çakışma yoksa dosyayı planlar', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      const preview = await service.previewMove([source], targetDir, NO_OVERWRITE)
      expect(preview.planned).toEqual([
        {
          opType: 'move',
          sourcePath: source,
          targetPath: join(targetDir, 'kaynak.txt')
        }
      ])
      expect(preview.skipped).toEqual([])
      expect(preview.warnings).toEqual([])
      // Ön izleme fs'e dokunmaz.
      expect(existsSync(join(targetDir, 'kaynak.txt'))).toBe(false)
      expect(existsSync(source)).toBe(true)
    })

    it('çakışmada skip/ask politikası hedefi atlar ve uyarı üretir', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'yeni')
      writeIn(targetDir, 'kaynak.txt', 'eski')

      const skipped = await service.previewMove([source], targetDir, {
        overwrite: 'skip',
        createTargetIfMissing: false
      })
      expect(skipped.planned).toEqual([])
      expect(skipped.skipped).toEqual([
        {
          sourcePath: source,
          targetPath: join(targetDir, 'kaynak.txt'),
          reason: 'Hedef zaten var'
        }
      ])
      expect(skipped.warnings.length).toBeGreaterThan(0)

      const ask = await service.previewMove([source], targetDir, {
        overwrite: 'ask',
        createTargetIfMissing: false
      })
      expect(ask.planned).toEqual([])
      expect(ask.skipped[0].reason).toMatch(/politika/)
    })

    it("çakışmada 'rename' politikası boş ad üretir", async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'yeni')
      writeIn(targetDir, 'kaynak.txt', 'eski')

      const preview = await service.previewMove([source], targetDir, {
        overwrite: 'rename',
        createTargetIfMissing: false
      })
      expect(preview.skipped).toEqual([])
      expect(preview.planned).toHaveLength(1)
      expect(preview.planned[0].targetPath).toBe(join(targetDir, 'kaynak (1).txt'))
      expect(preview.planned[0].reason).toMatch(/yeni ad/)
    })

    it("çakışmada 'overwrite' politikası üzerine yazmayı planlar", async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'yeni')
      writeIn(targetDir, 'kaynak.txt', 'eski')

      const preview = await service.previewMove([source], targetDir, {
        overwrite: 'overwrite',
        createTargetIfMissing: false
      })
      expect(preview.planned).toHaveLength(1)
      expect(preview.planned[0].targetPath).toBe(join(targetDir, 'kaynak.txt'))
      expect(preview.planned[0].reason).toMatch(/üzerine/)
    })

    it('hedef klasör yoksa createTargetIfMissing=false atlar, true planlar', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      const missing = join(root, 'henuz-yok')

      const refused = await service.previewMove([source], missing, {
        overwrite: 'skip',
        createTargetIfMissing: false
      })
      expect(refused.planned).toEqual([])
      expect(refused.skipped).toHaveLength(1)
      expect(refused.skipped[0].reason).toBe('Hedef klasör yok')
      expect(refused.warnings[0]).toMatch(/bulunamadı/)

      const allowed = await service.previewMove([source], missing, {
        overwrite: 'skip',
        createTargetIfMissing: true
      })
      expect(allowed.skipped).toEqual([])
      expect(allowed.planned).toHaveLength(1)
      expect(allowed.planned[0].targetPath).toBe(join(missing, 'kaynak.txt'))
      expect(allowed.warnings[0]).toMatch(/oluşturulacak/)
    })

    it('aynı klasöre taşımayı ve klasörün kendi altına taşınmasını atlar', async () => {
      const file = writeIn(workDir, 'a.txt', 'a')
      const sameDir = await service.previewMove([file], workDir, NO_OVERWRITE)
      expect(sameDir.planned).toEqual([])
      expect(sameDir.skipped[0].reason).toMatch(/zaten hedef klasörde/)

      const sub = join(workDir, 'alt')
      mkdirSync(sub)
      const intoSelf = await service.previewMove([sub], sub, NO_OVERWRITE)
      expect(intoSelf.planned).toEqual([])
      expect(intoSelf.skipped[0].reason).toMatch(/kendi alt klasörüne/)
    })
  })

  describe('move', () => {
    it('dosyayı gerçekten taşır, operations kaydı ve geçerli undo verisi bırakır', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'taşınacak içerik')

      const result = await service.move([source], targetDir, NO_OVERWRITE)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results).toMatchObject({
        total: 1,
        succeeded: 1,
        failed: 0,
        skipped: 0
      })
      expect(result.results.operations).toEqual([
        {
          opType: 'move',
          sourcePath: source,
          targetPath: join(targetDir, 'kaynak.txt'),
          status: 'success'
        }
      ])
      expect(existsSync(source)).toBe(false)
      expect(readFileSync(join(targetDir, 'kaynak.txt'), 'utf8')).toBe('taşınacak içerik')

      const rows = operationsRepo.listRecent()
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        opType: 'move',
        sourcePath: source,
        targetPath: join(targetDir, 'kaynak.txt'),
        status: 'success'
      })
      expect(rows[0].undoToken).toBeTruthy()
      expect(rows[0].undoPayloadJson).toBeTruthy()

      const payload = JSON.parse(rows[0].undoPayloadJson as string) as UndoPayload
      expect(payload).toEqual({ from: source, to: join(targetDir, 'kaynak.txt') })
      await applyUndo('move', payload)
      expect(readFileSync(source, 'utf8')).toBe('taşınacak içerik')
      expect(existsSync(join(targetDir, 'kaynak.txt'))).toBe(false)
    })

    it('createTargetIfMissing=true hedef klasörü oluşturur', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      const missing = join(root, 'yeni', 'hedef')

      const result = await service.move([source], missing, {
        overwrite: 'skip',
        createTargetIfMissing: true
      })

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results.succeeded).toBe(1)
      expect(existsSync(source)).toBe(false)
      expect(readFileSync(join(missing, 'kaynak.txt'), 'utf8')).toBe('veri')
    })

    it("overwrite='overwrite' hedef dosyanın üzerine yazar", async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'yeni içerik')
      writeIn(targetDir, 'kaynak.txt', 'eski içerik')

      const result = await service.move([source], targetDir, {
        overwrite: 'overwrite',
        createTargetIfMissing: false
      })

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results.succeeded).toBe(1)
      expect(result.results.failed).toBe(0)
      expect(readFileSync(join(targetDir, 'kaynak.txt'), 'utf8')).toBe('yeni içerik')
      expect(existsSync(source)).toBe(false)
    })

    it('çakışmada skip politikası kaynağı yerinde bırakır ve raporlar', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'yeni')
      writeIn(targetDir, 'kaynak.txt', 'eski')

      const result = await service.move([source], targetDir, NO_OVERWRITE)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results).toMatchObject({ total: 1, succeeded: 0, failed: 0, skipped: 1 })
      expect(result.results.operations[0]).toMatchObject({
        status: 'skipped',
        message: 'Hedef zaten var'
      })
      expect(readFileSync(source, 'utf8')).toBe('yeni')
      expect(readFileSync(join(targetDir, 'kaynak.txt'), 'utf8')).toBe('eski')
      expect(operationsRepo.listRecent()).toEqual([])
    })

    it('klasörü içeriğiyle birlikte taşır', async () => {
      const folder = join(workDir, 'proje')
      writeIn(folder, 'dosya.txt', 'içerik')
      mkdirSync(join(folder, 'alt'))

      const result = await service.move([folder], targetDir, NO_OVERWRITE)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results.succeeded).toBe(1)
      expect(existsSync(folder)).toBe(false)
      expect(readFileSync(join(targetDir, 'proje', 'dosya.txt'), 'utf8')).toBe('içerik')
      expect(existsSync(join(targetDir, 'proje', 'alt'))).toBe(true)
    })
  })

  describe('copy', () => {
    it('kopyalar, kaynağı korur ve undo payload geçerlidir', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'kopyalanacak')

      const result = await service.copy([source], targetDir, COPY_PRESERVE)

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results.succeeded).toBe(1)
      expect(result.results.operations[0]).toMatchObject({ opType: 'copy', status: 'success' })
      expect(existsSync(source)).toBe(true)
      expect(readFileSync(join(targetDir, 'kaynak.txt'), 'utf8')).toBe('kopyalanacak')

      const rows = operationsRepo.listRecent()
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ opType: 'copy', status: 'success' })
      expect(rows[0].undoToken).toBeTruthy()
      const payload = JSON.parse(rows[0].undoPayloadJson as string) as UndoPayload
      expect(payload).toEqual({ sourcePath: source, targetPath: join(targetDir, 'kaynak.txt') })
      await applyUndo('copy', payload)
      expect(existsSync(join(targetDir, 'kaynak.txt'))).toBe(false)
      expect(existsSync(source)).toBe(true)
    })

    it('preserveTimestamps=true değiştirme tarihini korur', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      const oldDate = new Date('2021-03-04T05:06:07Z')
      utimesSync(source, oldDate, oldDate)

      const result = await service.copy([source], targetDir, {
        ...COPY_PRESERVE,
        preserveTimestamps: true
      })

      expect(result.ok).toBe(true)
      const copied = join(targetDir, 'kaynak.txt')
      expect(Math.abs(statSync(copied).mtimeMs - oldDate.getTime())).toBeLessThan(2000)
    })

    it('preserveTimestamps=false yeni değiştirme tarihi kullanır', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      const oldDate = new Date('2000-01-01T00:00:00Z')
      utimesSync(source, oldDate, oldDate)

      const result = await service.copy([source], targetDir, {
        ...COPY_PRESERVE,
        preserveTimestamps: false
      })

      expect(result.ok).toBe(true)
      const copied = join(targetDir, 'kaynak.txt')
      expect(statSync(copied).mtimeMs).toBeGreaterThan(oldDate.getTime() + 24 * 60 * 60 * 1000)
    })

    it('previewCopy çakışmada rename politikasıyla boş ad planlar', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'yeni')
      writeIn(targetDir, 'kaynak.txt', 'eski')
      const preview = await service.previewCopy([source], targetDir, {
        ...COPY_PRESERVE,
        overwrite: 'rename'
      })
      expect(preview.planned[0].targetPath).toBe(join(targetDir, 'kaynak (1).txt'))
      expect(existsSync(join(targetDir, 'kaynak (1).txt'))).toBe(false)
    })
  })

  describe('rename', () => {
    it('previewRename sıra numarası ve dolgu ile hedefleri üretir', async () => {
      const first = writeIn(workDir, 'a.txt', 'a')
      const second = writeIn(workDir, 'b.txt', 'b')

      const preview = await service.previewRename([first, second], {
        pattern: 'dosya_{n}',
        counterStart: 1,
        counterPadding: 3
      })

      expect(preview.planned).toEqual([
        {
          opType: 'rename',
          sourcePath: first,
          targetPath: join(workDir, 'dosya_001.txt')
        },
        {
          opType: 'rename',
          sourcePath: second,
          targetPath: join(workDir, 'dosya_002.txt')
        }
      ])
      expect(existsSync(join(workDir, 'dosya_001.txt'))).toBe(false)
    })

    it('rename dosyaları yeniden adlandırır, operations ve undo verisi bırakır', async () => {
      const first = writeIn(workDir, 'a.txt', 'aaa')
      const second = writeIn(workDir, 'b.txt', 'bbb')

      const result = await service.rename([first, second], { pattern: 'dosya_{n}' })

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.results).toMatchObject({ total: 2, succeeded: 2, failed: 0, skipped: 0 })
      expect(existsSync(join(workDir, 'a.txt'))).toBe(false)
      expect(readFileSync(join(workDir, 'dosya_001.txt'), 'utf8')).toBe('aaa')
      expect(readFileSync(join(workDir, 'dosya_002.txt'), 'utf8')).toBe('bbb')

      const rows = operationsRepo.listRecent()
      expect(rows).toHaveLength(2)
      expect(rows.every((row) => row.opType === 'rename' && row.status === 'success')).toBe(true)
      expect(rows.every((row) => Boolean(row.undoToken) && Boolean(row.undoPayloadJson))).toBe(true)
      const firstRow = rows.find((row) => row.sourcePath === first)
      expect(firstRow).toBeDefined()
      const payload = JSON.parse(
        (firstRow as { undoPayloadJson: string }).undoPayloadJson
      ) as UndoPayload
      expect(payload).toEqual({
        oldPath: first,
        newPath: join(workDir, 'dosya_001.txt')
      })
      await applyUndo('rename', payload)
      expect(readFileSync(first, 'utf8')).toBe('aaa')
    })

    it('çakışma varsa previewRename hata verir, rename hiçbir şeyi değiştirmez', async () => {
      const first = writeIn(workDir, 'a.txt', 'a')
      writeIn(workDir, 'dosya_001.txt', 'mevcut')

      await expect(service.previewRename([first], { pattern: 'dosya_{n}' })).rejects.toThrow(
        /Çakışma/
      )

      const result = await service.rename([first], { pattern: 'dosya_{n}' })
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toMatch(/Çakışma/)
      expect(existsSync(first)).toBe(true)
      expect(readFileSync(join(workDir, 'dosya_001.txt'), 'utf8')).toBe('mevcut')
    })

    it('klasör adını uzantı eklemeden değiştirir', async () => {
      const folder = join(workDir, 'eski-klasor')
      mkdirSync(folder)
      const result = await service.rename([folder], { pattern: 'klasor_{n}' })
      expect(result.ok).toBe(true)
      expect(existsSync(join(workDir, 'klasor_001'))).toBe(true)
      expect(existsSync(folder)).toBe(false)
    })

    it("desende '{n}' yoksa hata verir", async () => {
      const file = writeIn(workDir, 'a.txt', 'a')
      const result = await service.rename([file], { pattern: 'sabit' })
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toMatch(/\{n\}/)
    })
  })

  describe('createFolder', () => {
    it('yeni klasör oluşturur', async () => {
      const result = await service.createFolder(workDir, 'yeni klasor')
      expect(result).toEqual({ ok: true, path: join(workDir, 'yeni klasor') })
      expect(existsSync(join(workDir, 'yeni klasor'))).toBe(true)
      expect(statSync(join(workDir, 'yeni klasor')).isDirectory()).toBe(true)
    })

    it('zaten var olan klasörde hata döndürür', async () => {
      mkdirSync(join(workDir, 'mevcut'))
      const result = await service.createFolder(workDir, 'mevcut')
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toMatch(/zaten var/)
    })

    it('geçersiz ad reddedilir', async () => {
      const result = await service.createFolder(workDir, 'a/b')
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toMatch(/Geçersiz/)
    })
  })

  describe('analyzeFolder', () => {
    it('toplam boyut, dosya/klasör sayısı ve uzantı dağılımını hesaplar', async () => {
      writeIn(workDir, 'a.txt', '12345')
      writeIn(workDir, 'b.txt', '123')
      writeIn(workDir, 'notlar.MD', '12')
      writeIn(join(workDir, 'sub', 'derin'), 'c.log', '1234567')
      mkdirSync(join(workDir, 'bos'))

      const analysis = await service.analyzeFolder(workDir)

      expect(analysis.totalSize).toBe(17)
      expect(analysis.fileCount).toBe(4)
      expect(analysis.dirCount).toBe(3)
      expect(analysis.byExtension).toEqual({
        txt: { count: 2, size: 8 },
        md: { count: 1, size: 2 },
        log: { count: 1, size: 7 }
      })
    })
  })

  describe('pathGuard entegrasyonu', () => {
    it('yasak klasörü taramaz', async () => {
      await expect(service.scanFolder('C:\\Windows')).rejects.toBeInstanceOf(PathGuardError)
      await expect(service.analyzeFolder('C:\\Windows')).rejects.toBeInstanceOf(PathGuardError)
    })

    it('yasak hedefe taşımayı reddeder', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      await expect(
        service.previewMove([source], 'C:\\Windows\\Temp', NO_OVERWRITE)
      ).rejects.toBeInstanceOf(PathGuardError)

      const result = await service.move([source], 'C:\\Windows\\Temp', NO_OVERWRITE)
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toMatch(/Yasak|izin/)
      expect(existsSync(source)).toBe(true)
    })

    it('izin verilen kökler dışındaki hedefi reddeder', async () => {
      const source = writeIn(workDir, 'kaynak.txt', 'veri')
      const result = await service.copy([source], 'Z:\\olmayan\\hedef', COPY_PRESERVE)
      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.error).toMatch(/İzin verilen|Yasak/i)
    })
  })
})
