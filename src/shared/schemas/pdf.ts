import { z } from 'zod'
import { filePathSchema } from './fileOperations'

const MAX_PDF_COUNT = 100
const MAX_PAGE_COUNT = 20_000
const MAX_RANGE_LENGTH = 2_000

function parsePageRangeParts(expression: string, pageCount?: number): number[] {
  const value = expression.trim()
  if (!value) throw new Error('Sayfa aralığı boş olamaz')
  const pages: number[] = []
  const seen = new Set<number>()

  for (const rawPart of value.split(',')) {
    const part = rawPart.trim()
    const match = /^(\d+)(?:-(\d+))?$/.exec(part)
    if (!match) throw new Error(`Geçersiz sayfa aralığı: ${part || value}`)
    const start = Number(match[1])
    const end = match[2] === undefined ? start : Number(match[2])
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < 1) {
      throw new Error('Sayfa numaraları 1 veya daha büyük olmalıdır')
    }
    if (end < start) throw new Error(`Ters sayfa aralığı geçersiz: ${part}`)
    if (pageCount !== undefined && end > pageCount) {
      throw new Error(`Sayfa aralığı PDF sayfa sayısını aşıyor (${pageCount}): ${part}`)
    }
    for (let page = start; page <= end; page += 1) {
      if (seen.has(page)) throw new Error(`Sayfa aralığında tekrar var: ${page}`)
      seen.add(page)
      pages.push(page)
      if (pages.length > MAX_PAGE_COUNT) throw new Error('Sayfa aralığı çok büyük')
    }
  }
  return pages
}

export function parsePageRanges(expression: string, pageCount?: number): number[] {
  return parsePageRangeParts(expression, pageCount)
}

const pageRangeSchema = z
  .string()
  .trim()
  .min(1, 'Sayfa aralığı boş olamaz')
  .max(MAX_RANGE_LENGTH, 'Sayfa aralığı çok uzun')
  .refine((value) => {
    try {
      parsePageRangeParts(value)
      return true
    } catch {
      return false
    }
  }, 'Geçersiz sayfa aralığı')

const splitRangeSchema = z
  .array(pageRangeSchema)
  .min(1, 'En az bir aralık girilmelidir')
  .max(MAX_PDF_COUNT, 'Çok fazla aralık')

export const mergeRequestSchema = z.object({
  inputs: z
    .array(filePathSchema)
    .min(2, 'Birleştirmek için en az iki PDF seçin')
    .max(MAX_PDF_COUNT),
  outputPath: filePathSchema,
  overwrite: z.boolean().optional()
})

export const splitRequestSchema = z
  .object({
    input: filePathSchema,
    mode: z.enum(['ranges', 'everyPage']),
    ranges: splitRangeSchema.optional(),
    outputDir: filePathSchema,
    prefix: z.string().trim().min(1).max(120).optional(),
    overwrite: z.boolean().optional()
  })
  .refine((request) => request.mode !== 'ranges' || (request.ranges?.length ?? 0) > 0, {
    message: 'Aralık modunda en az bir aralık girilmelidir',
    path: ['ranges']
  })

export const extractPagesRequestSchema = z.object({
  input: filePathSchema,
  pages: pageRangeSchema,
  outputPath: filePathSchema,
  overwrite: z.boolean().optional()
})

export const reorderPagesRequestSchema = z.object({
  input: filePathSchema,
  order: z.array(z.number().int().min(1).max(MAX_PAGE_COUNT)).min(1).max(MAX_PAGE_COUNT),
  outputPath: filePathSchema,
  overwrite: z.boolean().optional()
})

export const rotatePagesRequestSchema = z.object({
  input: filePathSchema,
  pages: pageRangeSchema,
  degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]),
  outputPath: filePathSchema,
  overwrite: z.boolean().optional()
})

export const compressRequestSchema = z.object({
  input: filePathSchema,
  outputPath: filePathSchema,
  overwrite: z.boolean().optional()
})

export const imagesToPdfRequestSchema = z.object({
  images: z.array(filePathSchema).min(1).max(MAX_PDF_COUNT),
  outputPath: filePathSchema,
  pageSize: z.enum(['fit', 'a4', 'letter']).optional()
})

export const extractTextRequestSchema = z.object({
  input: filePathSchema,
  outputPath: filePathSchema.optional()
})

export const createDocxRequestSchema = z.object({
  outputPath: filePathSchema,
  title: z.string().max(500).optional(),
  paragraphs: z.array(z.string().max(20_000)).max(10_000)
})

export const extractDocxTextRequestSchema = z.object({
  input: filePathSchema,
  outputPath: filePathSchema.optional()
})

export const pdfInspectRequestSchema = z.object({ input: filePathSchema })
export const pdfPickOutputPathRequestSchema = z.object({
  defaultName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(
      (value) => !/[<>:"/\\|?*]/.test(value) && ![...value].some((char) => char.charCodeAt(0) < 32),
      'Dosya adı geçersiz'
    )
    .optional()
})

export const opResultSchema = z.object({
  id: z.string(),
  opType: z.string(),
  status: z.string(),
  outputPath: filePathSchema
})

export const pdfOperationResultSchema = z.object({
  ok: z.boolean(),
  outputPath: filePathSchema.optional(),
  outputPaths: z.array(filePathSchema).optional(),
  pageCount: z.number().int().min(0).optional(),
  textLength: z.number().int().min(0).optional(),
  text: z.string().optional(),
  sizeBefore: z.number().min(0).optional(),
  sizeAfter: z.number().min(0).optional(),
  encrypted: z.boolean().optional(),
  operations: z.array(opResultSchema)
})

export type MergeRequest = z.infer<typeof mergeRequestSchema>
export type SplitRequest = z.infer<typeof splitRequestSchema>
export type ExtractPagesRequest = z.infer<typeof extractPagesRequestSchema>
export type ReorderPagesRequest = z.infer<typeof reorderPagesRequestSchema>
export type RotatePagesRequest = z.infer<typeof rotatePagesRequestSchema>
export type CompressRequest = z.infer<typeof compressRequestSchema>
export type ImagesToPdfRequest = z.infer<typeof imagesToPdfRequestSchema>
export type ExtractTextRequest = z.infer<typeof extractTextRequestSchema>
export type CreateDocxRequest = z.infer<typeof createDocxRequestSchema>
export type ExtractDocxTextRequest = z.infer<typeof extractDocxTextRequestSchema>
export type PdfOperationResult = z.infer<typeof pdfOperationResultSchema>
export type OpResult = z.infer<typeof opResultSchema>

export interface PdfInspection {
  input: string
  pageCount: number
  size: number
  encrypted: boolean
}
