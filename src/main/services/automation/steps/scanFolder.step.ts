import { scanFolderStepSchema } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const scanFolderExecutor: StepExecutor = {
  type: 'scanFolder',
  async execute(ctx, rawStep) {
    const step = scanFolderStepSchema.parse(rawStep)
    const dir = interpolateForFile(ctx, step.params.dir)
    pathGuard.assertAllowed(dir)
    const files = await ctx.fileService.scanFolder(dir, {
      recursive: step.params.recursive,
      filter: step.params.filter
    })
    ctx.state.files = files
    if (!ctx.vars.sourceDir) ctx.vars.sourceDir = dir
    ctx.log('info', `Klasör tarandı: ${files.length} öğe`, { dir, stepIndex: stepIndex(ctx) })
    return {
      status: 'success',
      message: `${files.length} öğe bulundu`,
      details: { count: files.length, files }
    }
  }
}
