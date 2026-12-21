import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { sql } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'

const EXPECTED_TABLES = [
  'automation_run_steps',
  'automation_runs',
  'automations',
  'operations',
  'profile_launches',
  'safe_roots',
  'settings',
  'work_profiles'
]

const EXPECTED_INDEXES: Record<string, string> = {
  idx_runs_started: 'automation_runs',
  idx_steps_run: 'automation_run_steps',
  idx_ops_run: 'operations'
}

interface MasterRow {
  name: string
  type: string
  tbl_name: string
  sql: string | null
}

describe('veritabanı şeması (migration)', () => {
  let handle: DbHandle

  beforeEach(() => {
    handle = createDb(':memory:')
  })

  afterEach(() => {
    handle.close()
  })

  it('sqlite_master 8 uygulama tablosunu içerir', () => {
    const rows = handle.db.all<MasterRow>(
      sql`SELECT name, type, tbl_name, sql FROM sqlite_master WHERE type = 'table'`
    )
    const appTables = rows
      .map((row) => row.name)
      .filter((name) => !name.startsWith('sqlite_') && name !== '__drizzle_migrations')
      .sort()

    expect(appTables).toEqual([...EXPECTED_TABLES].sort())
  })

  it('gerekli indeksler doğru tablolarda oluşur', () => {
    const rows = handle.db.all<MasterRow>(
      sql`SELECT name, type, tbl_name, sql FROM sqlite_master WHERE type = 'index'`
    )
    const indexes = new Map(rows.map((row) => [row.name, row]))

    for (const [indexName, tableName] of Object.entries(EXPECTED_INDEXES)) {
      const index = indexes.get(indexName)
      expect(index, `${indexName} indeksi bulunamadı`).toBeDefined()
      expect(index?.tbl_name).toBe(tableName)
    }

    expect(indexes.get('idx_runs_started')?.sql?.toUpperCase()).toContain('DESC')
    expect(indexes.has('safe_roots_path_unique')).toBe(true)
  })

  it('automation_runs tablosunun varsayılanları ve kolonları doğru', () => {
    const columns = handle.db.all<{ name: string; notnull: number; dflt_value: string | null }>(
      sql`PRAGMA table_info('automations')`
    )
    const isTemplate = columns.find((column) => column.name === 'is_template')
    expect(isTemplate?.notnull).toBe(1)
    expect(isTemplate?.dflt_value).toBe('0')
  })

  it('foreign_keys açık ve run silinince adımlar cascade ile silinir', () => {
    const fk = handle.db.get<{ foreign_keys: number }>(sql`PRAGMA foreign_keys`)
    expect(fk?.foreign_keys).toBe(1)

    handle.db.run(
      sql`INSERT INTO automation_runs (id, automation_name, status, started_at) VALUES ('run-1', 'Test', 'running', 1000)`
    )
    handle.db.run(
      sql`INSERT INTO automation_run_steps (run_id, step_index, step_type, status) VALUES ('run-1', 0, 'noop', 'pending'), ('run-1', 1, 'noop', 'pending')`
    )

    handle.db.run(sql`DELETE FROM automation_runs WHERE id = 'run-1'`)

    const remaining = handle.db.get<{ count: number }>(
      sql`SELECT COUNT(*) AS count FROM automation_run_steps WHERE run_id = 'run-1'`
    )
    expect(remaining?.count).toBe(0)
  })

  it('dosya tabanlı DB WAL modunda açılır', () => {
    const dir = mkdtempSync(join(tmpdir(), 'automation-center-db-'))
    const fileHandle = createDb(join(dir, 'test.db'))
    try {
      const mode = fileHandle.db.get<{ journal_mode: string }>(sql`PRAGMA journal_mode`)
      expect(mode?.journal_mode).toBe('wal')
    } finally {
      fileHandle.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
