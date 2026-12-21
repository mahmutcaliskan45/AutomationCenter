import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'fs'
import { homedir, tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createTrashService, type TrashService } from '../infra/trash'

function trashDataEntries(trashDir: string): string[] {
  return readdirSync(trashDir).filter((name) => !name.startsWith('.'))
}

describe('trash servisi', () => {
  let root: string
  let trashDir: string
  let srcDir: string
  let trash: TrashService

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-trash-'))
    trashDir = join(root, 'trash')
    srcDir = join(root, 'src')
    mkdirSync(srcDir, { recursive: true })
    // Test geçici klasörü homedir dışında kalırsa bile izinli olsun.
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
    trash = createTrashService({ trashDir })
  })

  afterEach(() => {
    resetPathGuard()
    rmSync(root, { recursive: true, force: true })
  })

  it('moveToTrash: dosya çöp klasörüne taşınır, kaynak kalmaz', () => {
    const src = join(srcDir, 'belge.txt')
    writeFileSync(src, 'merhaba')

    const result = trash.moveToTrash(src, 'op-1')

    expect(existsSync(src)).toBe(false)
    expect(existsSync(result.trashPath)).toBe(true)
    expect(result.trashPath).toBe(join(trashDir, 'op-1__belge.txt'))
    expect(result.originalPath.toLowerCase()).toBe(resolve(src).toLowerCase())
    expect(result.size).toBe(7)
    expect(readFileSync(result.trashPath, 'utf8')).toBe('merhaba')
  })

  it('restoreFromTrash: dosya orijinal yerine geri döner', () => {
    const src = join(srcDir, 'belge.txt')
    writeFileSync(src, 'icerik')
    const moved = trash.moveToTrash(src, 'op-2')

    const restored = trash.restoreFromTrash('op-2')

    expect(existsSync(src)).toBe(true)
    expect(readFileSync(src, 'utf8')).toBe('icerik')
    expect(restored.restoredPath.toLowerCase()).toBe(resolve(src).toLowerCase())
    expect(existsSync(moved.trashPath)).toBe(false)
  })

  it('restoreFromTrash: hedef doluysa çakışma hatası fırlatır, mevcut dosyaya dokunmaz', () => {
    const src = join(srcDir, 'belge.txt')
    writeFileSync(src, 'eski')
    trash.moveToTrash(src, 'op-3')
    writeFileSync(src, 'yeni')

    expect(() => trash.restoreFromTrash('op-3')).toThrow(/zaten mevcut/)
    expect(readFileSync(src, 'utf8')).toBe('yeni')
    expect(existsSync(join(trashDir, 'op-3__belge.txt'))).toBe(true)
  })

  it('restoreFromTrash: bilinmeyen işlem kimliği hata fırlatır', () => {
    expect(() => trash.restoreFromTrash('olmayan-islem')).toThrow(/bulunamadı/)
  })

  it('purgeTrash(0): tüm çöp öğelerini siler', () => {
    const a = join(srcDir, 'a.txt')
    const b = join(srcDir, 'b.txt')
    writeFileSync(a, 'a')
    writeFileSync(b, 'b')
    trash.moveToTrash(a, 'op-a')
    trash.moveToTrash(b, 'op-b')

    expect(trash.purgeTrash(0)).toBe(2)
    expect(trashDataEntries(trashDir)).toEqual([])
  })

  it('purgeTrash(olderThanDays): yalnızca eski öğeleri siler', () => {
    const oldSrc = join(srcDir, 'eski.txt')
    const newSrc = join(srcDir, 'yeni.txt')
    writeFileSync(oldSrc, 'eski')
    writeFileSync(newSrc, 'yeni')
    const oldMoved = trash.moveToTrash(oldSrc, 'op-old')
    trash.moveToTrash(newSrc, 'op-new')

    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
    utimesSync(oldMoved.trashPath, tenDaysAgo, tenDaysAgo)

    expect(trash.purgeTrash(5)).toBe(1)
    expect(existsSync(oldMoved.trashPath)).toBe(false)
    expect(trashDataEntries(trashDir)).toEqual(['op-new__yeni.txt'])
  })

  it('listTrash sidecar meta ile özgün yolu döndürür; seçili öğeyi kalıcı silebilir', () => {
    const src = join(srcDir, 'listed.txt')
    writeFileSync(src, 'content')
    const moved = trash.moveToTrash(src, 'op-listed')
    const listed = trash.listTrash()
    expect(listed).toHaveLength(1)
    expect(listed[0]).toMatchObject({
      fileName: 'op-listed__listed.txt',
      trashPath: moved.trashPath,
      originalPath: resolve(src),
      size: 7
    })
    expect(typeof listed[0].trashedAt).toBe('number')

    trash.purgeTrashItem(listed[0].fileName)
    expect(existsSync(moved.trashPath)).toBe(false)
    expect(trash.listTrash()).toEqual([])
  })

  it('purgeTrashItem yol taşması ve bilinmeyen öğeyi reddeder', () => {
    expect(() => trash.purgeTrashItem('../escape')).toThrow(/Geçersiz/)
    expect(() => trash.purgeTrashItem('missing.txt')).toThrow(/bulunamadı/)
  })

  it('aynı opId ile ikinci taşıma çakışma hatası verir', () => {
    const a = join(srcDir, 'a.txt')
    const b = join(srcDir, 'a.txt')
    writeFileSync(a, 'bir')
    trash.moveToTrash(a, 'op-dup')
    writeFileSync(b, 'iki')

    expect(() => trash.moveToTrash(b, 'op-dup')).toThrow(/zaten mevcut/)
    expect(existsSync(b)).toBe(true)
  })

  it('geçersiz opId (yol ayırıcı) reddedilir', () => {
    const src = join(srcDir, 'a.txt')
    writeFileSync(src, 'a')
    expect(() => trash.moveToTrash(src, '../kacis')).toThrow(/Geçersiz işlem kimliği/)
  })
})
