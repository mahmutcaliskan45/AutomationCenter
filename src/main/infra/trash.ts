import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'fs'
import { basename, dirname, join, parse, resolve } from 'path'
import { appPaths } from './appPaths'
import * as pathGuard from './pathGuard'

const META_DIR_NAME = '.meta'
const META_FILE_SUFFIX = '.json'
const MS_PER_DAY = 24 * 60 * 60 * 1000

export interface TrashMoveResult {
  trashPath: string
  originalPath: string
  size: number
}

export interface TrashRestoreResult {
  restoredPath: string
}

export interface TrashItem {
  fileName: string
  trashPath: string
  originalPath: string
  size: number
  trashedAt: number
}

export interface TrashService {
  moveToTrash: (sourcePath: string, opId: string) => TrashMoveResult
  restoreFromTrash: (opId: string) => TrashRestoreResult
  listTrash: () => TrashItem[]
  purgeTrashItem: (fileName: string) => void
  purgeTrash: (olderThanDays: number) => number
}

export interface TrashServiceOptions {
  trashDir: string
  assertAllowed?: (targetPath: string) => void
}

interface TrashMeta {
  originalPath: string
  opId: string
  size: number
  trashedAt: number
}

/**
 * Çöp öğesinin meta dosyasının yolu. Meta, veri dosyasının hemen yanındaki
 * `.meta` klasöründe tutulur; merkezi bir meta.json veya DB kaydı kullanılmaz.
 */
export function trashMetaPath(trashPath: string): string {
  const trashDir = dirname(trashPath)
  return join(trashDir, META_DIR_NAME, `${basename(trashPath)}${META_FILE_SUFFIX}`)
}

function assertValidOpId(opId: string): void {
  if (
    typeof opId !== 'string' ||
    opId.length === 0 ||
    opId.length > 200 ||
    opId === '.' ||
    opId === '..' ||
    opId.includes('..') ||
    /[\\/:*?"<>|\0]/.test(opId)
  ) {
    throw new Error(`Geçersiz işlem kimliği: ${String(opId)}`)
  }
}

function toAbsolute(targetPath: string): string {
  if (typeof targetPath !== 'string' || targetPath.trim().length === 0) {
    throw new Error('Yol boş olamaz')
  }
  return resolve(targetPath)
}

function sameVolume(a: string, b: string): boolean {
  return parse(toAbsolute(a)).root.toLowerCase() === parse(toAbsolute(b)).root.toLowerCase()
}

/** Aynı sürücüde rename, farklı sürücüde kopyala + sil. Hata durumunda hedefi temizler. */
function moveEntry(from: string, to: string): void {
  if (sameVolume(from, to)) {
    try {
      renameSync(from, to)
      return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
    }
  }

  cpSync(from, to, {
    recursive: true,
    preserveTimestamps: true,
    errorOnExist: true,
    force: false
  })
  try {
    rmSync(from, { recursive: true, force: false })
  } catch (error) {
    try {
      rmSync(to, { recursive: true, force: true })
    } catch {
      // geri alma temizliği başarısız olsa da asıl hatayı koru
    }
    throw error
  }
}

function entrySize(targetPath: string): number {
  const stats = lstatSync(targetPath)
  if (stats.isSymbolicLink()) return stats.size
  if (stats.isDirectory()) {
    let total = 0
    for (const name of readdirSync(targetPath)) {
      total += entrySize(join(targetPath, name))
    }
    return total
  }
  return stats.size
}

function writeMeta(trashPath: string, meta: TrashMeta): void {
  const metaPath = trashMetaPath(trashPath)
  const metaDir = dirname(metaPath)
  const tmpPath = `${metaPath}.tmp`
  mkdirSync(metaDir, { recursive: true })
  writeFileSync(tmpPath, JSON.stringify(meta, null, 2), 'utf8')
  renameSync(tmpPath, metaPath)
}

function readMeta(trashPath: string): TrashMeta {
  const metaPath = trashMetaPath(trashPath)
  if (!existsSync(metaPath)) {
    throw new Error(`Çöp meta kaydı bulunamadı: ${metaPath}`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(metaPath, 'utf8'))
  } catch (error) {
    throw new Error(`Çöp meta kaydı okunamadı: ${metaPath}`, { cause: error })
  }
  const candidate = parsed as Partial<TrashMeta> | null
  if (
    !candidate ||
    typeof candidate.originalPath !== 'string' ||
    candidate.originalPath.length === 0
  ) {
    throw new Error(`Çöp meta kaydı geçersiz: ${metaPath}`)
  }
  return {
    originalPath: candidate.originalPath,
    opId: typeof candidate.opId === 'string' ? candidate.opId : '',
    size: typeof candidate.size === 'number' ? candidate.size : 0,
    trashedAt: typeof candidate.trashedAt === 'number' ? candidate.trashedAt : 0
  }
}

export function createTrashService(options: TrashServiceOptions): TrashService {
  const assertAllowed = options.assertAllowed ?? pathGuard.assertAllowed
  const trashDirOf = (): string => toAbsolute(options.trashDir)

  function moveToTrash(sourcePath: string, opId: string): TrashMoveResult {
    assertAllowed(sourcePath)
    assertValidOpId(opId)

    const source = toAbsolute(sourcePath)
    if (!existsSync(source)) {
      throw new Error(`Çöpe taşınacak öğe bulunamadı: ${source}`)
    }

    const trashDir = trashDirOf()
    const trashPath = join(trashDir, `${opId}__${basename(source)}`)
    assertAllowed(trashDir)
    assertAllowed(trashPath)
    assertAllowed(trashMetaPath(trashPath))
    if (existsSync(trashPath) || existsSync(trashMetaPath(trashPath))) {
      throw new Error(`Çöp hedefi zaten mevcut (işlem kimliği tekrar kullanılamaz): ${trashPath}`)
    }

    mkdirSync(trashDir, { recursive: true })
    const size = entrySize(source)

    moveEntry(source, trashPath)
    try {
      writeMeta(trashPath, { originalPath: source, opId, size, trashedAt: Date.now() })
    } catch (error) {
      // Meta yazılamazsa taşımayı geri al; yarım kayıt bırakma.
      try {
        moveEntry(trashPath, source)
      } catch {
        // geri alma başarısız olsa da asıl hatayı fırlat
      }
      throw error
    }

    return { trashPath, originalPath: source, size }
  }

  function restoreFromTrash(opId: string): TrashRestoreResult {
    assertValidOpId(opId)

    const trashDir = trashDirOf()
    assertAllowed(trashDir)
    if (!existsSync(trashDir)) {
      throw new Error(`Çöp klasörü bulunamadı: ${trashDir}`)
    }

    const matches = readdirSync(trashDir).filter(
      (name) => !name.startsWith('.') && name.startsWith(`${opId}__`)
    )
    if (matches.length === 0) {
      throw new Error(`İşlem için çöp kaydı bulunamadı: ${opId}`)
    }
    if (matches.length > 1) {
      throw new Error(`İşlem için birden fazla çöp kaydı bulundu: ${opId}`)
    }

    const trashPath = join(trashDir, matches[0])
    assertAllowed(trashPath)
    assertAllowed(trashMetaPath(trashPath))
    const meta = readMeta(trashPath)
    const originalPath = toAbsolute(meta.originalPath)

    assertAllowed(originalPath)
    if (existsSync(originalPath)) {
      throw new Error(`Geri yükleme hedefi zaten mevcut: ${originalPath}`)
    }

    mkdirSync(dirname(originalPath), { recursive: true })
    moveEntry(trashPath, originalPath)
    try {
      rmSync(trashMetaPath(trashPath), { force: true })
    } catch {
      // meta temizliği başarısız olsa da dosya geri yüklendi
    }

    return { restoredPath: originalPath }
  }

  function listTrash(): TrashItem[] {
    const trashDir = trashDirOf()
    assertAllowed(trashDir)
    if (!existsSync(trashDir)) return []

    return readdirSync(trashDir, { withFileTypes: true })
      .filter((entry) => !entry.name.startsWith('.') && (entry.isFile() || entry.isDirectory()))
      .map((entry) => {
        const trashPath = join(trashDir, entry.name)
        assertAllowed(trashPath)
        assertAllowed(trashMetaPath(trashPath))
        const stats = lstatSync(trashPath)
        let originalPath = ''
        try {
          originalPath = readMeta(trashPath).originalPath
        } catch {
          // Orphaned/corrupt items remain visible so the user can permanently remove them.
        }
        return {
          fileName: entry.name,
          trashPath,
          originalPath,
          size: entrySize(trashPath),
          trashedAt: stats.mtimeMs
        }
      })
      .sort((a, b) => b.trashedAt - a.trashedAt)
  }

  function purgeTrashItem(fileName: string): void {
    if (
      typeof fileName !== 'string' ||
      fileName.length === 0 ||
      fileName.startsWith('.') ||
      basename(fileName) !== fileName ||
      /[\\/\\0]/.test(fileName)
    ) {
      throw new Error('Geçersiz çöp öğesi adı')
    }
    const trashPath = join(trashDirOf(), fileName)
    assertAllowed(trashPath)
    assertAllowed(trashMetaPath(trashPath))
    if (!existsSync(trashPath)) throw new Error(`Çöp öğesi bulunamadı: ${fileName}`)
    rmSync(trashPath, { recursive: true, force: false })
    try {
      rmSync(trashMetaPath(trashPath), { force: true })
    } catch {
      // Öğenin silinmesi başarılı oldu; meta temizliği best effort.
    }
  }

  function purgeTrash(olderThanDays: number): number {
    if (typeof olderThanDays !== 'number' || !Number.isFinite(olderThanDays) || olderThanDays < 0) {
      throw new Error('olderThanDays 0 veya pozitif bir sayı olmalı')
    }

    const trashDir = trashDirOf()
    assertAllowed(trashDir)
    if (!existsSync(trashDir)) return 0

    const cutoff = Date.now() - olderThanDays * MS_PER_DAY
    let removedCount = 0

    for (const entry of readdirSync(trashDir, { withFileTypes: true })) {
      // .meta klasörü ve diğer gizli öğeler veri öğesi değildir
      if (entry.name.startsWith('.')) continue

      const fullPath = join(trashDir, entry.name)
      assertAllowed(fullPath)
      assertAllowed(trashMetaPath(fullPath))
      let mtimeMs: number
      try {
        mtimeMs = lstatSync(fullPath).mtimeMs
      } catch {
        continue
      }
      if (olderThanDays > 0 && mtimeMs > cutoff) continue

      rmSync(fullPath, { recursive: true, force: true })
      try {
        rmSync(trashMetaPath(fullPath), { force: true })
      } catch {
        // meta temizliği başarısız olsa da öğe silindi
      }
      removedCount += 1
    }

    return removedCount
  }

  return { moveToTrash, restoreFromTrash, listTrash, purgeTrashItem, purgeTrash }
}

let defaultService: TrashService | undefined

function getDefaultService(): TrashService {
  if (!defaultService) {
    defaultService = createTrashService({ trashDir: appPaths.trashDir })
  }
  return defaultService
}

export function moveToTrash(sourcePath: string, opId: string): TrashMoveResult {
  return getDefaultService().moveToTrash(sourcePath, opId)
}

export function restoreFromTrash(opId: string): TrashRestoreResult {
  return getDefaultService().restoreFromTrash(opId)
}

export function listTrash(): TrashItem[] {
  return getDefaultService().listTrash()
}

export function purgeTrashItem(fileName: string): void {
  getDefaultService().purgeTrashItem(fileName)
}

export function purgeTrash(olderThanDays: number): number {
  return getDefaultService().purgeTrash(olderThanDays)
}
