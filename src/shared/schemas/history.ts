import { z } from 'zod'

const timestampSchema = z.number().int().nonnegative()
const paginationSchema = {
  limit: z.number().int().min(1).max(500).optional(),
  offset: z.number().int().min(0).optional()
}

export const historyRunFiltersSchema = z.object({
  ...paginationSchema,
  status: z.enum(['pending', 'running', 'success', 'failed', 'cancelled']).optional(),
  automationId: z.string().min(1).optional(),
  fromTimestamp: timestampSchema.optional(),
  toTimestamp: timestampSchema.optional()
})

export const historyOperationFiltersSchema = z.object({
  ...paginationSchema,
  runId: z.string().min(1).optional(),
  opType: z.string().min(1).optional(),
  status: z.enum(['planned', 'running', 'success', 'failed', 'skipped']).optional(),
  hasUndo: z.boolean().optional(),
  fromTimestamp: timestampSchema.optional(),
  toTimestamp: timestampSchema.optional()
})

export const historyGetRunSchema = z.string().min(1)
export const historyRerunSchema = z.object({
  runId: z.string().min(1),
  overrideVariables: z.record(z.string(), z.string()).optional()
})
export const historyUndoOperationSchema = z.string().min(1)
export const historyUndoRunSchema = z.string().min(1)
export const trashFileNameSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (fileName) => !fileName.startsWith('.') && !fileName.includes('/') && !fileName.includes('\\'),
    'Geçersiz çöp öğesi adı'
  )
export const trashPurgeExpiredSchema = z.object({
  olderThanDays: z.number().int().min(0).max(365).optional()
})

export type HistoryRunFilters = z.infer<typeof historyRunFiltersSchema>
export type HistoryOperationFilters = z.infer<typeof historyOperationFiltersSchema>

export interface HistoryRunRow {
  id: string
  automationId: string | null
  automationName: string
  status: string
  variablesJson: string | null
  startedAt: number
  finishedAt: number | null
  error: string | null
  summaryJson: string | null
}

export interface HistoryStepRow {
  id: number
  runId: string
  stepIndex: number
  stepType: string
  status: string
  startedAt: number | null
  finishedAt: number | null
  message: string | null
  detailsJson: string | null
}

export interface HistoryOperationRow {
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

export interface HistoryTrashItem {
  fileName: string
  trashPath: string
  originalPath: string
  size: number
  trashedAt: number
}
