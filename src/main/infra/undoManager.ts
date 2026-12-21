import { randomUUID } from 'crypto'
import { access, cp, mkdir, rename, rm } from 'fs/promises'
import { dirname, parse, resolve } from 'path'
import * as pathGuard from './pathGuard'
import { trashMetaPath } from './trash'

export type UndoOpType = 'move' | 'rename' | 'copy' | 'delete' | 'pdf_output'

export interface UndoPathPair {
  sourcePath: string
  targetPath: string
}

export type UndoPayload =
  | { from: string; to: string }
  | { oldPath: string; newPath: string }
  | { sourcePath: string; targetPath: string }
  | { trashPath: string; originalPath: string }
  | { createdPath: string }

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function assertPayloadField(value: unknown, field: string): asserts value is string {
  if (!isNonEmptyString(value)) {
    throw new Error(`Geçersiz geri alma verisi: '${field}' alanı eksik veya boş`)
  }
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

function sameVolume(a: string, b: string): boolean {
  return parse(resolve(a)).root.toLowerCase() === parse(resolve(b)).root.toLowerCase()
}

/** Aynı sürücüde rename, farklı sürücüde kopyala + sil. Çakışma kontrolü çağıranın sorumluluğundadır. */
async function movePath(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true })

  if (sameVolume(from, to)) {
    try {
      await rename(from, to)
      return
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error
    }
  }

  await cp(from, to, {
    recursive: true,
    preserveTimestamps: true,
    errorOnExist: true,
    force: false
  })
  try {
    await rm(from, { recursive: true, force: false })
  } catch (error) {
    await rm(to, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}

async function moveWithConflictCheck(from: string, to: string, label: string): Promise<void> {
  if (!(await pathExists(from))) {
    throw new Error(`${label}: kaynak bulunamadı: ${from}`)
  }
  if (await pathExists(to)) {
    throw new Error(`${label}: hedef zaten mevcut: ${to}`)
  }
  await movePath(from, to)
}

/** Yeni bir geri alma jetonu üretir (uuid v4). */
export function createUndoToken(): string {
  return randomUUID()
}

/**
 * Servislerin `operations` kaydı için geri alma verisi üretir.
 * - move: {from, to}
 * - rename: {oldPath, newPath}
 * - delete: sourcePath = orijinal yol, targetPath = çöp yolu
 */
export function buildUndoPayload(opType: UndoOpType, paths: UndoPathPair): UndoPayload {
  const { sourcePath, targetPath } = paths
  switch (opType) {
    case 'move':
      return { from: sourcePath, to: targetPath }
    case 'rename':
      return { oldPath: sourcePath, newPath: targetPath }
    case 'copy':
      return { sourcePath, targetPath }
    case 'delete':
      return { trashPath: targetPath, originalPath: sourcePath }
    default:
      throw new Error(`Desteklenmeyen geri alma türü: ${String(opType)}`)
  }
}

/**
 * Bir dosya işlemini geri alır. Her adımda önce çakışma kontrolü yapar;
 * çakışma varsa hata fırlatır ve yarım işlem bırakmaz.
 */
export async function applyUndo(opType: UndoOpType, undoPayload: UndoPayload): Promise<void> {
  switch (opType) {
    case 'move': {
      const payload = undoPayload as { from?: unknown; to?: unknown }
      assertPayloadField(payload.from, 'from')
      assertPayloadField(payload.to, 'to')
      pathGuard.assertAllowed(payload.from)
      pathGuard.assertAllowed(payload.to)
      // İleri işlem: from → to. Geri alma: to → from.
      await moveWithConflictCheck(payload.to, payload.from, 'move geri alma')
      return
    }

    case 'rename': {
      const payload = undoPayload as { oldPath?: unknown; newPath?: unknown }
      assertPayloadField(payload.oldPath, 'oldPath')
      assertPayloadField(payload.newPath, 'newPath')
      pathGuard.assertAllowed(payload.oldPath)
      pathGuard.assertAllowed(payload.newPath)
      // İleri işlem: oldPath → newPath. Geri alma: newPath → oldPath.
      await moveWithConflictCheck(payload.newPath, payload.oldPath, 'rename geri alma')
      return
    }

    case 'copy': {
      const payload = undoPayload as { sourcePath?: unknown; targetPath?: unknown }
      assertPayloadField(payload.sourcePath, 'sourcePath')
      assertPayloadField(payload.targetPath, 'targetPath')
      pathGuard.assertAllowed(payload.sourcePath)
      pathGuard.assertAllowed(payload.targetPath)
      // Kopya hedefi doğrudan silinir (çöpe taşınmaz); onay servis katmanında alınır.
      if (!(await pathExists(payload.targetPath))) {
        throw new Error(`copy geri alma: kopya hedefi bulunamadı: ${payload.targetPath}`)
      }
      await rm(payload.targetPath, { recursive: true, force: false })
      return
    }

    case 'pdf_output': {
      const payload = undoPayload as { createdPath?: unknown }
      assertPayloadField(payload.createdPath, 'createdPath')
      pathGuard.assertAllowed(payload.createdPath)
      if (!(await pathExists(payload.createdPath))) {
        throw new Error(`PDF çıktısı geri alma: çıktı bulunamadı: ${payload.createdPath}`)
      }
      await rm(payload.createdPath, { recursive: true, force: false })
      return
    }

    case 'delete': {
      const payload = undoPayload as { trashPath?: unknown; originalPath?: unknown }
      assertPayloadField(payload.trashPath, 'trashPath')
      assertPayloadField(payload.originalPath, 'originalPath')
      pathGuard.assertAllowed(payload.originalPath)
      pathGuard.assertAllowed(payload.trashPath)
      // Çöpteki dosyayı orijinal konumuna geri taşı.
      await moveWithConflictCheck(payload.trashPath, payload.originalPath, 'delete geri alma')
      await rm(trashMetaPath(payload.trashPath), { force: true }).catch(() => undefined)
      return
    }

    default:
      throw new Error(`Desteklenmeyen geri alma türü: ${String(opType)}`)
  }
}
