import { basename, extname, resolve } from 'path'
import { splitPdfStepSchema } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const splitPdfExecutor: StepExecutor = {
  type: 'splitPdf',
  async execute(ctx, rawStep) {
    const step = splitPdfStepSchema.parse(rawStep)
    const input = step.params.input
      ? resolve(interpolateForFile(ctx, step.params.input))
      : ctx.state.files.find((file) => file.ext.toLowerCase() === 'pdf')?.path
    if (!input) throw new Error('Bölünecek PDF bulunamadı')
    const resolvedInput = resolve(input)
    const outputDir = resolve(interpolateForFile(ctx, step.params.outputDir))
    const prefix = step.params.prefix
      ? interpolateForFile(ctx, step.params.prefix)
      : basename(resolvedInput, extname(resolvedInput))
    pathGuard.assertAllowed(resolvedInput)
    pathGuard.assertAllowed(outputDir)

    if (ctx.dryRun) {
      const count =
        step.params.mode === 'everyPage'
          ? (await ctx.pdfService.inspect(resolvedInput)).pageCount
          : (step.params.ranges?.length ?? 0)
      const outputPaths = Array.from({ length: count }, (_, index) =>
        resolve(outputDir, `${prefix}_${String(index + 1).padStart(3, '0')}.pdf`)
      )
      for (const outputPath of outputPaths) pathGuard.assertAllowed(outputPath)
      return {
        status: 'success',
        message: `${outputPaths.length} PDF çıktısı planlandı`,
        details: {
          planned: outputPaths.map((targetPath) => ({
            stepIndex: stepIndex(ctx),
            opType: 'splitPdf',
            sourcePath: resolvedInput,
            targetPath
          })),
          input: resolvedInput,
          outputPaths
        }
      }
    }

    const result = await ctx.pdfService.splitPdf({
      input: resolvedInput,
      mode: step.params.mode,
      ranges: step.params.ranges,
      outputDir,
      prefix,
      overwrite: step.params.overwrite
    })
    if (!result.ok) throw new Error('PDF bölünemedi')
    return {
      status: 'success',
      message: `${result.outputPaths?.length ?? 0} PDF çıktısı oluşturuldu`,
      details: result
    }
  }
}
