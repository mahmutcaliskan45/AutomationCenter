import { randomUUID } from 'crypto'
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  type SQL
} from 'drizzle-orm'
import type { AppDb } from '../db/client'
import { operations } from '../db/schema'
import type { OperationStatus } from '../../shared/schemas/fileOperations'

export interface OperationRow {
  id: string
  runId: string | null
  opType: string
  sourcePath: string | null
  targetPath: string | null
  status: string
  undoToken: string | null
  undoPayloadJson: string | null
  undoStatus: string | null
  undoneAt: number | null
  createdAt: number
  message: string | null
}

export interface CreateOperationInput {
  runId?: string | null
  opType: string
  sourcePath?: string | null
  targetPath?: string | null
  status?: OperationStatus
  undoToken?: string | null
  undoPayloadJson?: string | null
  undoStatus?: 'available' | 'undone' | 'failed' | null
  message?: string | null
}
export interface OperationFilters {
  limit?: number
  offset?: number
  runId?: string
  opType?: string
  status?: string
  hasUndo?: boolean
  fromTimestamp?: number
  toTimestamp?: number
}

export interface OperationsRepo {
  /** Yeni işlem kaydı oluşturur ve üretilen uuid kimliği döndürür. */
  create: (op: CreateOperationInput) => string
  updateStatus: (id: string, status: OperationStatus, message?: string) => void
  markUndone: (id: string, undoneAt?: number) => void
  markUndoFailed: (id: string) => void
  getById: (id: string) => OperationRow | null
  listByRun: (runId: string) => OperationRow[]
  listRecent: (limit?: number) => OperationRow[]
  listOperationsFiltered: (filters?: OperationFilters) => {
    operations: OperationRow[]
    total: number
  }
  /** undo_status = 'available' olan işlem sayısı (geri alınabilir işlemler). */
  countUndoAvailable: () => number
}

function normalizedLimit(limit = 50): number {
  return Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 500) : 50
}
function normalizedOffset(offset = 0): number {
  return Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0
}

export function createOperationsRepo(db: AppDb): OperationsRepo {
  function create(op: CreateOperationInput): string {
    const id = randomUUID()
    const undoToken = op.undoToken ?? null
    db.insert(operations)
      .values({
        id,
        runId: op.runId ?? null,
        opType: op.opType,
        sourcePath: op.sourcePath ?? null,
        targetPath: op.targetPath ?? null,
        status: op.status ?? 'success',
        undoToken,
        undoPayloadJson: op.undoPayloadJson ?? null,
        undoStatus: op.undoStatus ?? (undoToken ? 'available' : null),
        undoneAt: null,
        createdAt: Date.now(),
        message: op.message ?? null
      })
      .run()
    return id
  }

  function updateStatus(id: string, status: OperationStatus, message?: string): void {
    db.update(operations)
      .set(message === undefined ? { status } : { status, message })
      .where(eq(operations.id, id))
      .run()
  }

  function markUndone(id: string, undoneAt = Date.now()): void {
    db.update(operations).set({ undoStatus: 'undone', undoneAt }).where(eq(operations.id, id)).run()
  }

  function markUndoFailed(id: string): void {
    db.update(operations).set({ undoStatus: 'failed' }).where(eq(operations.id, id)).run()
  }

  function getById(id: string): OperationRow | null {
    return db.select().from(operations).where(eq(operations.id, id)).get() ?? null
  }

  function listByRun(runId: string): OperationRow[] {
    return db
      .select()
      .from(operations)
      .where(eq(operations.runId, runId))
      .orderBy(asc(operations.createdAt), asc(operations.id))
      .all()
  }

  function listRecent(limit = 50): OperationRow[] {
    return db
      .select()
      .from(operations)
      .orderBy(desc(operations.createdAt), desc(operations.id))
      .limit(normalizedLimit(limit))
      .all()
  }

  function listOperationsFiltered(filters: OperationFilters = {}): {
    operations: OperationRow[]
    total: number
  } {
    const conditions: SQL[] = []
    if (filters.runId) conditions.push(eq(operations.runId, filters.runId))
    if (filters.opType) conditions.push(eq(operations.opType, filters.opType))
    if (filters.status) conditions.push(eq(operations.status, filters.status))
    if (filters.hasUndo === true) {
      conditions.push(isNotNull(operations.undoToken), eq(operations.undoStatus, 'available'))
    } else if (filters.hasUndo === false) {
      conditions.push(or(isNull(operations.undoToken), ne(operations.undoStatus, 'available'))!)
    }
    if (filters.fromTimestamp !== undefined)
      conditions.push(gte(operations.createdAt, filters.fromTimestamp))
    if (filters.toTimestamp !== undefined)
      conditions.push(lte(operations.createdAt, filters.toTimestamp))
    const where = conditions.length ? and(...conditions) : undefined
    const total = db.select({ value: count() }).from(operations).where(where).get()?.value ?? 0
    const rows = db
      .select()
      .from(operations)
      .where(where)
      .orderBy(desc(operations.createdAt), desc(operations.id))
      .limit(normalizedLimit(filters.limit))
      .offset(normalizedOffset(filters.offset))
      .all()
    return { operations: rows, total }
  }

  function countUndoAvailable(): number {
    return (
      db
        .select({ value: count() })
        .from(operations)
        .where(eq(operations.undoStatus, 'available'))
        .get()?.value ?? 0
    )
  }

  return {
    create,
    updateStatus,
    markUndone,
    markUndoFailed,
    getById,
    listByRun,
    listRecent,
    listOperationsFiltered,
    countUndoAvailable
  }
}
