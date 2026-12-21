import { eq } from 'drizzle-orm'
import type { AppDb } from '../db/client'
import { settings } from '../db/schema'

export interface SettingsRepo {
  get<T>(key: string): T | undefined
  set(key: string, value: unknown): void
  delete(key: string): void
  getAll(): Record<string, unknown>
}

function parseValue(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
}

export function createSettingsRepo(db: AppDb): SettingsRepo {
  return {
    get<T>(key: string): T | undefined {
      const row = db.select().from(settings).where(eq(settings.key, key)).get()
      if (!row) return undefined
      return parseValue(row.value) as T | undefined
    },

    set(key: string, value: unknown): void {
      const serialized = JSON.stringify(value)
      if (serialized === undefined) {
        throw new TypeError(`Ayar değeri JSON olarak serileştirilemedi: ${key}`)
      }
      const updatedAt = Date.now()
      db.insert(settings)
        .values({ key, value: serialized, updatedAt })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: serialized, updatedAt }
        })
        .run()
    },

    delete(key: string): void {
      db.delete(settings).where(eq(settings.key, key)).run()
    },

    getAll(): Record<string, unknown> {
      const rows = db.select().from(settings).all()
      const result: Record<string, unknown> = {}
      for (const row of rows) {
        const value = parseValue(row.value)
        if (value !== undefined) {
          result[row.key] = value
        }
      }
      return result
    }
  }
}
