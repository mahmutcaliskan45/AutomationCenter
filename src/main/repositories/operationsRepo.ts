import { randomUUID } from 'crypto'
import { asc, desc, eq } from 'drizzle-orm'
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
  message?: string | null
}

export interface OperationsRepo {
  /** Yeni işlem kaydı oluşturur ve üretilen uuid kimliği döndürür. */
  create: (op: CreateOperationInput) => string
  updateStatus: (id: string, status: OperationStatus, message?: string) => void
  listByRun: (runId: string) => OperationRow[]
  listRecent: (limit?: number) => OperationRow[]
}

export function createOperationsRepo(db: AppDb): OperationsRepo {
  function create(op: CreateOperationInput): string {
    const id = randomUUID()
    db.insert(operations)
      .values({
        id,
        runId: op.runId ?? null,
        opType: op.opType,
        sourcePath: op.sourcePath ?? null,
        targetPath: op.targetPath ?? null,
        status: op.status ?? 'success',
        undoToken: op.undoToken ?? null,
        undoPayloadJson: op.undoPayloadJson ?? null,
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

  function listByRun(runId: string): OperationRow[] {
    return db
      .select()
      .from(operations)
      .where(eq(operations.runId, runId))
      .orderBy(asc(operations.createdAt), asc(operations.id))
      .all()
  }

  function listRecent(limit = 50): OperationRow[] {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 500) : 50
    return db
      .select()
      .from(operations)
      .orderBy(desc(operations.createdAt), desc(operations.id))
      .limit(safeLimit)
      .all()
  }

  return { create, updateStatus, listByRun, listRecent }
}
