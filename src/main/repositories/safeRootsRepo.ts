import { eq } from 'drizzle-orm'
import { homedir } from 'os'
import { parse, resolve, sep } from 'path'
import type { AppDb } from '../db/client'
import { safeRoots } from '../db/schema'
import * as pathGuard from '../infra/pathGuard'

const IS_WINDOWS = process.platform === 'win32'

export interface SafeRootRow {
  id: number
  path: string
  createdAt: number
}

export interface SafeRootsRepo {
  list: () => SafeRootRow[]
  add: (path: string) => void
  remove: (id: number) => void
  resolveAll: () => string[]
}

/** Sondaki ayırıcıyı atar (sürücü kökü hariç) ve mutlak yola çevirir. */
function normalizeForStorage(inputPath: string): string {
  const resolved = resolve(inputPath)
  const root = parse(resolved).root
  if (resolved.length > root.length && resolved.endsWith(sep)) {
    return resolved.slice(0, -1)
  }
  return resolved
}

function pathKey(inputPath: string): string {
  const normalized = normalizeForStorage(inputPath)
  return IS_WINDOWS ? normalized.toLowerCase() : normalized
}

export function createSafeRootsRepo(db: AppDb): SafeRootsRepo {
  function list(): SafeRootRow[] {
    return db
      .select({
        id: safeRoots.id,
        path: safeRoots.path,
        createdAt: safeRoots.createdAt
      })
      .from(safeRoots)
      .orderBy(safeRoots.id)
      .all()
  }

  function resolveAll(): string[] {
    const seen = new Set<string>()
    const result: string[] = []
    for (const candidate of [homedir(), ...list().map((row) => row.path)]) {
      const normalized = normalizeForStorage(candidate)
      const key = IS_WINDOWS ? normalized.toLowerCase() : normalized
      if (seen.has(key)) continue
      seen.add(key)
      result.push(normalized)
    }
    return result
  }

  function add(inputPath: string): void {
    if (typeof inputPath !== 'string' || inputPath.trim().length === 0) {
      throw new Error('Güvenli kök yolu boş olamaz')
    }

    // Yeni kök; homedir altında ya da mevcut güvenli köklerden birinin altında olmalı.
    const allowedRoots = resolveAll()
    pathGuard.assertAllowedWithinRoots(inputPath, allowedRoots)

    const normalized = normalizeForStorage(inputPath)
    const key = pathKey(normalized)
    if (list().some((row) => pathKey(row.path) === key)) {
      throw new Error(`Güvenli kök zaten kayıtlı: ${normalized}`)
    }

    db.insert(safeRoots).values({ path: normalized, createdAt: Date.now() }).run()
  }

  function remove(id: number): void {
    db.delete(safeRoots).where(eq(safeRoots.id, id)).run()
  }

  return { list, add, remove, resolveAll }
}
