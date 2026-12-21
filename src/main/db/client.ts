import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { mkdirSync } from 'fs'
import { dirname } from 'path'
import { appPaths } from '../infra/appPaths'
import * as schema from './schema'

export type AppDb = BetterSQLite3Database<typeof schema>

export interface DbHandle {
  db: AppDb
  close: () => void
}

/**
 * SQLite bağlantısını açar, WAL + foreign_keys pragma'larını uygular ve
 * bekleyen migration'ları çalıştırır. Testler `:memory:` ile çağırabilir.
 */
export function createDb(dbPath: string, migrationsDir: string = appPaths.migrationsDir): DbHandle {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true })
  }

  const sqlite = new Database(dbPath)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')

  const db = drizzle(sqlite, { schema })
  migrate(db, { migrationsFolder: migrationsDir })

  return {
    db,
    close: () => {
      sqlite.close()
    }
  }
}

let singleton: DbHandle | undefined

/** Uygulama genelindeki tek DB bağlantısını döndürür (ilk çağrıda açar ve migrate eder). */
export function getDb(): AppDb {
  if (!singleton) {
    singleton = createDb(appPaths.dbPath)
  }
  return singleton.db
}

/** Açık singleton bağlantıyı kapatır; birden fazla çağrıda güvenlidir. */
export function closeDb(): void {
  if (!singleton) return
  const handle = singleton
  singleton = undefined
  handle.close()
}
