import { z } from 'zod'

const MAX_PATH_LENGTH = 4096
const MAX_BATCH_SIZE = 1000
// Windows dosya/klasör adlarında yasak karakterler.
const INVALID_NAME_CHARS = /[<>:"/\\|?*]/

function hasControlChar(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) < 32) return true
  }
  return false
}

function isPlainName(value: string): boolean {
  if (value === '.' || value === '..') return false
  if (value.endsWith('.') || value.endsWith(' ')) return false
  return !INVALID_NAME_CHARS.test(value) && !hasControlChar(value)
}

function isValidPattern(value: string): boolean {
  const withoutPlaceholder = value.split('{n}').join('')
  return (
    !INVALID_NAME_CHARS.test(withoutPlaceholder) &&
    !hasControlChar(withoutPlaceholder) &&
    !value.endsWith('.') &&
    !value.endsWith(' ')
  )
}

export const filePathSchema = z
  .string()
  .trim()
  .min(1, 'Yol boş olamaz')
  .max(MAX_PATH_LENGTH, 'Yol çok uzun')

export const fileNameSchema = z
  .string()
  .trim()
  .min(1, 'Ad boş olamaz')
  .max(255, 'Ad çok uzun')
  .refine(isPlainName, 'Ad geçersiz karakter içeriyor veya ayrılmış bir ad')

export const overwritePolicySchema = z.enum(['ask', 'skip', 'rename', 'overwrite'])
export type OverwritePolicy = z.infer<typeof overwritePolicySchema>

export const fileFilterSchema = z
  .object({
    extensions: z.array(z.string().trim().min(1)).max(50).optional(),
    nameContains: z.string().trim().min(1).max(200).optional(),
    minSizeBytes: z.number().min(0).optional(),
    maxSizeBytes: z.number().min(0).optional(),
    modifiedAfter: z.number().min(0).optional(),
    modifiedBefore: z.number().min(0).optional()
  })
  .refine(
    (data) =>
      data.minSizeBytes === undefined ||
      data.maxSizeBytes === undefined ||
      data.minSizeBytes <= data.maxSizeBytes,
    { message: 'minSizeBytes, maxSizeBytes değerinden büyük olamaz' }
  )
  .refine(
    (data) =>
      data.modifiedAfter === undefined ||
      data.modifiedBefore === undefined ||
      data.modifiedAfter <= data.modifiedBefore,
    { message: 'modifiedAfter, modifiedBefore değerinden büyük olamaz' }
  )
export type FileFilter = z.infer<typeof fileFilterSchema>

export const fileEntrySchema = z.object({
  path: filePathSchema,
  name: z.string(),
  ext: z.string(),
  size: z.number().int().min(0),
  modifiedAt: z.number(),
  isDirectory: z.boolean()
})
export type FileEntry = z.infer<typeof fileEntrySchema>

export const moveOptionsSchema = z.object({
  overwrite: overwritePolicySchema.default('ask'),
  createTargetIfMissing: z.boolean().default(false)
})
export type MoveOptions = z.infer<typeof moveOptionsSchema>

export const copyOptionsSchema = moveOptionsSchema.extend({
  preserveTimestamps: z.boolean().default(true)
})
export type CopyOptions = z.infer<typeof copyOptionsSchema>

/** Yeniden adlandırma deseni: `{n}` sayaçla değiştirilir, uzantı kaynaktan korunur. */
export interface RenamePattern {
  pattern: string
  counterStart?: number
  counterPadding?: number
}

export const renamePatternSchema: z.ZodType<RenamePattern> = z.object({
  pattern: z
    .string()
    .trim()
    .min(1, 'Desen boş olamaz')
    .max(200, 'Desen çok uzun')
    .refine((value) => value.includes('{n}'), "Desen '{n}' yer tutucusunu içermelidir")
    .refine((value) => isValidPattern(value), 'Desen geçersiz karakter içeriyor'),
  counterStart: z.number().int().min(0).max(1_000_000).default(1),
  counterPadding: z.number().int().min(1).max(10).default(3)
})

export const plannedOperationSchema = z.object({
  opType: z.enum(['move', 'copy', 'rename']),
  sourcePath: filePathSchema,
  targetPath: filePathSchema,
  reason: z.string().optional()
})
export type PlannedOperation = z.infer<typeof plannedOperationSchema>

export const skipEntrySchema = z.object({
  sourcePath: z.string(),
  targetPath: z.string().optional(),
  reason: z.string()
})
export type SkipEntry = z.infer<typeof skipEntrySchema>

export const dryRunResultSchema = z.object({
  planned: z.array(plannedOperationSchema),
  skipped: z.array(skipEntrySchema),
  warnings: z.array(z.string())
})
export type DryRunResult = z.infer<typeof dryRunResultSchema>

export const operationStatusSchema = z.enum(['planned', 'running', 'success', 'failed', 'skipped'])
export type OperationStatus = z.infer<typeof operationStatusSchema>

export const operationOutcomeSchema = z.object({
  opType: z.enum(['move', 'copy', 'rename', 'createFolder']),
  sourcePath: z.string(),
  targetPath: z.string(),
  status: z.enum(['success', 'failed', 'skipped']),
  message: z.string().optional()
})
export type OperationOutcome = z.infer<typeof operationOutcomeSchema>

export interface FileOperationReport {
  total: number
  succeeded: number
  failed: number
  skipped: number
  durationMs: number
  operations: OperationOutcome[]
}

export interface ExtensionSummary {
  count: number
  size: number
}

export interface FolderAnalysis {
  totalSize: number
  fileCount: number
  dirCount: number
  byExtension: Record<string, ExtensionSummary>
}

export interface DuplicateGroup {
  hash: string
  size: number
  files: FileEntry[]
}

export interface DeepAnalysis {
  totalSize: number
  fileCount: number
  dirCount: number
  byExtension: Record<string, ExtensionSummary>
  largestFiles: FileEntry[]
  deepestPath: { path: string; depth: number }
  emptyDirs: string[]
  sizeHistogram: { bucket: string; count: number }[]
}

export const scanOptionsSchema = z.object({
  recursive: z.boolean().default(false),
  filter: fileFilterSchema.optional()
})
export type ScanOptions = z.input<typeof scanOptionsSchema>

export const scanRequestSchema = z.object({
  dir: filePathSchema,
  options: scanOptionsSchema.default({ recursive: false })
})

export const moveRequestSchema = z.object({
  sources: z
    .array(filePathSchema)
    .min(1, 'En az bir kaynak gerekli')
    .max(MAX_BATCH_SIZE, `Tek seferde en fazla ${MAX_BATCH_SIZE} öğe işlenebilir`),
  targetDir: filePathSchema,
  options: moveOptionsSchema.default({ overwrite: 'ask', createTargetIfMissing: false })
})
export type MoveRequest = z.infer<typeof moveRequestSchema>

export const copyRequestSchema = z.object({
  sources: z
    .array(filePathSchema)
    .min(1, 'En az bir kaynak gerekli')
    .max(MAX_BATCH_SIZE, `Tek seferde en fazla ${MAX_BATCH_SIZE} öğe işlenebilir`),
  targetDir: filePathSchema,
  options: copyOptionsSchema.default({
    overwrite: 'ask',
    createTargetIfMissing: false,
    preserveTimestamps: true
  })
})
export type CopyRequest = z.infer<typeof copyRequestSchema>

export const renameRequestSchema = z.object({
  sources: z
    .array(filePathSchema)
    .min(1, 'En az bir kaynak gerekli')
    .max(MAX_BATCH_SIZE, `Tek seferde en fazla ${MAX_BATCH_SIZE} öğe işlenebilir`),
  pattern: renamePatternSchema
})
export type RenameRequest = z.infer<typeof renameRequestSchema>

export const createFolderRequestSchema = z.object({
  parentDir: filePathSchema,
  name: fileNameSchema
})
export type CreateFolderRequest = z.infer<typeof createFolderRequestSchema>

export const analyzeRequestSchema = z.object({
  dir: filePathSchema
})
export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>

export const duplicateOptionsSchema = z.object({
  recursive: z.boolean(),
  minSizeBytes: z.number().int().min(0).optional(),
  hashAlgorithm: z.literal('sha256').default('sha256')
})
export type DuplicateOptionsInput = z.input<typeof duplicateOptionsSchema>
export type DuplicateOptionsParsed = z.infer<typeof duplicateOptionsSchema>

export const findDuplicatesRequestSchema = z.object({
  rootDir: filePathSchema,
  options: duplicateOptionsSchema
})
export type FindDuplicatesRequest = z.infer<typeof findDuplicatesRequestSchema>

export const deepAnalyzeOptionsSchema = z.object({
  recursive: z.boolean(),
  topN: z.number().int().min(0).max(1000).default(10)
})
export type DeepAnalyzeOptionsInput = z.input<typeof deepAnalyzeOptionsSchema>
export type DeepAnalyzeOptionsParsed = z.infer<typeof deepAnalyzeOptionsSchema>

export const deepAnalyzeRequestSchema = z.object({
  rootDir: filePathSchema,
  options: deepAnalyzeOptionsSchema
})
export type DeepAnalyzeRequest = z.infer<typeof deepAnalyzeRequestSchema>
