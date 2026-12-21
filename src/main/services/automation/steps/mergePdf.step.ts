import { resolve } from 'path'
import { mergePdfStepSchema } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const mergePdfExecutor: StepExecutor = {
  type: 'mergePdf',
  async execute(ctx, rawStep) {
    const step = mergePdfStepSchema.parse(rawStep)
    const inputs =
      step.params.inputs?.map((path) => resolve(interpolateForFile(ctx, path))) ??
      ctx.state.files.filter((file) => file.ext.toLowerCase() === 'pdf').map((file) => file.path)
    const outputPath = resolve(interpolateForFile(ctx, step.params.outputPath))
    for (const input of inputs) pathGuard.assertAllowed(input)
    pathGuard.assertAllowed(outputPath)
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `PDF birleştirme planlandı: ${outputPath}`,
        details: {
          planned: [{ stepIndex: stepIndex(ctx), opType: 'mergePdf', targetPath: outputPath }],
          inputs,
          outputPath
        }
      }
    }
    const result = await ctx.pdfService.mergePdfs({
      inputs,
      outputPath,
      overwrite: step.params.overwrite
    })
    if (!result.ok) throw new Error('PDF dosyaları birleştirilemedi')
    return {
      status: 'success',
      message: `PDF dosyaları birleştirildi: ${result.outputPath ?? outputPath}`,
      details: result
    }
  }
}
