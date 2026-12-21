import { z } from 'zod'
import { fileFilterSchema, filePathSchema } from './fileOperations'

export const stepTypeSchema = z.enum([
  'moveFile',
  'copyFile',
  'renameFile',
  'scanFolder',
  'createFolder'
])
export type StepType = z.infer<typeof stepTypeSchema>

const stepBase = {
  id: z.string().trim().min(1).max(100),
  onError: z.enum(['stop', 'skip']).default('stop')
}
const sourceListSchema = z.array(filePathSchema).min(1).max(1000).optional()

export const scanFolderStepSchema = z.object({
  ...stepBase,
  type: z.literal('scanFolder'),
  params: z.object({
    dir: filePathSchema,
    recursive: z.boolean().optional(),
    filter: fileFilterSchema.optional()
  })
})
export const moveFileStepSchema = z.object({
  ...stepBase,
  type: z.literal('moveFile'),
  params: z.object({
    targetDir: filePathSchema,
    overwrite: z.enum(['skip', 'rename', 'overwrite']).optional(),
    sources: sourceListSchema
  })
})
export const copyFileStepSchema = z.object({
  ...stepBase,
  type: z.literal('copyFile'),
  params: z.object({
    targetDir: filePathSchema,
    overwrite: z.enum(['skip', 'rename', 'overwrite']).optional(),
    sources: sourceListSchema,
    preserveTimestamps: z.boolean().optional()
  })
})
export const renameFileStepSchema = z.object({
  ...stepBase,
  type: z.literal('renameFile'),
  params: z.object({ pattern: z.string().trim().min(1).max(200), sources: sourceListSchema })
})
export const createFolderStepSchema = z.object({
  ...stepBase,
  type: z.literal('createFolder'),
  params: z.object({ path: filePathSchema })
})

export const automationStepSchema = z.discriminatedUnion('type', [
  scanFolderStepSchema,
  moveFileStepSchema,
  copyFileStepSchema,
  renameFileStepSchema,
  createFolderStepSchema
])
export type AutomationStep = z.input<typeof automationStepSchema>

export const automationDefinitionSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  variables: z.record(z.string(), z.string()).optional(),
  steps: z.array(automationStepSchema).min(1).max(1000)
})
export type AutomationDefinition = z.input<typeof automationDefinitionSchema>

export const runStatusSchema = z.enum(['pending', 'running', 'success', 'failed', 'cancelled'])
export type RunStatus = z.infer<typeof runStatusSchema>
export const stepResultStatusSchema = z.enum(['pending', 'running', 'success', 'failed', 'skipped'])
export type StepResultStatus = z.infer<typeof stepResultStatusSchema>
export const stepResultSchema = z.object({
  stepIndex: z.number().int().min(0),
  type: stepTypeSchema,
  status: stepResultStatusSchema,
  message: z.string().optional(),
  details: z.unknown().optional()
})
export type StepResult = z.infer<typeof stepResultSchema>
export const runResultSchema = z.object({
  runId: z.string(),
  status: runStatusSchema,
  startedAt: z.number(),
  finishedAt: z.number().optional(),
  steps: z.array(stepResultSchema),
  summary: z.object({
    total: z.number().int(),
    succeeded: z.number().int(),
    failed: z.number().int(),
    skipped: z.number().int()
  })
})
export type RunResult = z.infer<typeof runResultSchema>

export const plannedOpSchema = z.object({
  stepIndex: z.number().int().min(0),
  opType: z.enum(['move', 'copy', 'rename', 'createFolder']),
  sourcePath: z.string().optional(),
  targetPath: z.string().optional(),
  reason: z.string().optional()
})
export type PlannedOp = z.infer<typeof plannedOpSchema>
export const skippedOpSchema = z.object({
  stepIndex: z.number().int().min(0),
  opType: stepTypeSchema,
  sourcePath: z.string().optional(),
  targetPath: z.string().optional(),
  reason: z.string()
})
export type SkipOp = z.infer<typeof skippedOpSchema>
export const automationDryRunResultSchema = z.object({
  planned: z.array(plannedOpSchema),
  skipped: z.array(skippedOpSchema),
  warnings: z.array(z.string())
})
export type AutomationDryRunResult = z.infer<typeof automationDryRunResultSchema>

export interface AutomationRunEvent {
  runId: string
  event: 'run:started' | 'step:started' | 'step:finished' | 'log' | 'run:finished'
  stepIndex?: number
  stepId?: string
  type?: StepType
  status?: string
  message?: string
  meta?: unknown
  result?: RunResult
}

export const automationIdSchema = z.string().trim().min(1).max(100)
export const automationUpdateRequestSchema = z.object({
  id: automationIdSchema,
  definition: automationDefinitionSchema
})
export const automationRunRequestSchema = z.object({
  definition: z.union([automationDefinitionSchema, automationIdSchema]),
  variables: z.record(z.string(), z.string()).optional()
})
export const automationPreviewRequestSchema = z.object({
  definition: z.union([automationDefinitionSchema, automationIdSchema]),
  variables: z.record(z.string(), z.string()).optional()
})
