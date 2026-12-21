import { z } from 'zod'
import { fileFilterSchema, filePathSchema } from './fileOperations'
import type { FileEntry } from './fileOperations'

export const conditionValueSchema = z.union([
  z.string().max(4096),
  z.number().finite(),
  z.boolean(),
  z.object({ var: z.string().trim().min(1).max(100) }).strict()
])
export type ConditionValue = z.infer<typeof conditionValueSchema>

export type Condition =
  | { and: Condition[] }
  | { or: Condition[] }
  | { not: Condition }
  | {
      op:
        | 'eq'
        | 'neq'
        | 'gt'
        | 'gte'
        | 'lt'
        | 'lte'
        | 'contains'
        | 'startsWith'
        | 'endsWith'
        | 'matches'
      left: ConditionValue
      right?: ConditionValue
    }

const comparisonConditionSchema = z
  .object({
    op: z.enum([
      'eq',
      'neq',
      'gt',
      'gte',
      'lt',
      'lte',
      'contains',
      'startsWith',
      'endsWith',
      'matches'
    ]),
    left: conditionValueSchema,
    right: conditionValueSchema.optional()
  })
  .strict()

function conditionSchemaAtDepth(depth: number): z.ZodType<Condition> {
  return z.lazy(() => {
    if (depth === 0) return comparisonConditionSchema as z.ZodType<Condition>
    const child = conditionSchemaAtDepth(depth - 1)
    return z.union([
      z.object({ and: z.array(child).min(1).max(100) }).strict(),
      z.object({ or: z.array(child).min(1).max(100) }).strict(),
      z.object({ not: child }).strict(),
      comparisonConditionSchema
    ]) as z.ZodType<Condition>
  })
}

export const conditionSchema = conditionSchemaAtDepth(32)

export interface ConditionContext {
  vars: Record<string, string>
  state: { files: FileEntry[]; lastError?: string }
  currentFile?: { fileName: string; fileExt: string; filePath: string; fileSizeMB: number }
  runId?: string
}

export const stepTypeSchema = z.enum([
  'moveFile',
  'copyFile',
  'renameFile',
  'scanFolder',
  'createFolder',
  'filterFiles',
  'mergePdf',
  'splitPdf',
  'launchApp',
  'openFolder',
  'openDocument',
  'wait',
  'askUser',
  'notify',
  'report'
])
export type StepType = z.infer<typeof stepTypeSchema>

const stepBase = {
  id: z.string().trim().min(1).max(100),
  onError: z.enum(['stop', 'skip']).default('stop'),
  condition: conditionSchema.optional()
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

export const filterFilesStepSchema = z.object({
  ...stepBase,
  type: z.literal('filterFiles'),
  params: z.object({ filter: fileFilterSchema })
})
export const mergePdfStepSchema = z.object({
  ...stepBase,
  type: z.literal('mergePdf'),
  params: z.object({
    inputs: z.array(filePathSchema).min(2).max(100).optional(),
    outputPath: filePathSchema,
    overwrite: z.boolean().optional()
  })
})
export const splitPdfStepSchema = z
  .object({
    ...stepBase,
    type: z.literal('splitPdf'),
    params: z.object({
      input: filePathSchema.optional(),
      mode: z.enum(['ranges', 'everyPage']),
      ranges: z.array(z.string().trim().min(1).max(2000)).min(1).max(100).optional(),
      outputDir: filePathSchema,
      prefix: z.string().trim().min(1).max(120).optional(),
      overwrite: z.boolean().optional()
    })
  })
  .refine((step) => step.params.mode !== 'ranges' || Boolean(step.params.ranges?.length), {
    message: 'Aralık modunda en az bir aralık girilmelidir',
    path: ['params', 'ranges']
  })
export const launchAppStepSchema = z.object({
  ...stepBase,
  type: z.literal('launchApp'),
  params: z.object({
    name: z.string().trim().min(1).max(260),
    path: filePathSchema.optional(),
    args: z.array(z.string().max(2000)).max(100).optional()
  })
})
export const openFolderStepSchema = z.object({
  ...stepBase,
  type: z.literal('openFolder'),
  params: z.object({ path: filePathSchema })
})
export const openDocumentStepSchema = z.object({
  ...stepBase,
  type: z.literal('openDocument'),
  params: z.object({ path: filePathSchema })
})
export const waitStepSchema = z.object({
  ...stepBase,
  type: z.literal('wait'),
  params: z.object({ milliseconds: z.number().int().min(0).max(3_600_000) })
})
export const askUserStepSchema = z.object({
  ...stepBase,
  type: z.literal('askUser'),
  params: z.object({
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(4000),
    confirmText: z.string().trim().min(1).max(80).optional(),
    cancelText: z.string().trim().min(1).max(80).optional()
  })
})
export const notifyStepSchema = z.object({
  ...stepBase,
  type: z.literal('notify'),
  params: z.object({
    title: z.string().trim().min(1).max(200),
    message: z.string().trim().min(1).max(4000),
    level: z.enum(['info', 'warning', 'error']).optional()
  })
})
export const reportStepSchema = z.object({
  ...stepBase,
  type: z.literal('report'),
  params: z.object({
    outputPath: filePathSchema,
    format: z.enum(['json', 'md', 'txt']).optional(),
    includeSteps: z.boolean().optional()
  })
})

export const automationStepSchema = z.discriminatedUnion('type', [
  scanFolderStepSchema,
  moveFileStepSchema,
  copyFileStepSchema,
  renameFileStepSchema,
  createFolderStepSchema,
  filterFilesStepSchema,
  mergePdfStepSchema,
  splitPdfStepSchema,
  launchAppStepSchema,
  openFolderStepSchema,
  openDocumentStepSchema,
  waitStepSchema,
  askUserStepSchema,
  notifyStepSchema,
  reportStepSchema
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
  opType: z.enum([
    'move',
    'copy',
    'rename',
    'createFolder',
    'mergePdf',
    'splitPdf',
    'launchApp',
    'openFolder',
    'openDocument',
    'wait',
    'askUser',
    'notify',
    'report'
  ]),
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
  event:
    'run:started' | 'step:started' | 'step:finished' | 'log' | 'run:finished' | 'ask' | 'notify'
  stepIndex?: number
  stepId?: string
  type?: StepType
  status?: string
  message?: string
  title?: string
  confirmText?: string
  cancelText?: string
  requestId?: string
  level?: 'info' | 'warning' | 'error'
  meta?: unknown
  result?: RunResult
}

export const automationAnswerRequestSchema = z.object({
  requestId: z.string().trim().min(1).max(100),
  confirmed: z.boolean()
})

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
