import { resolve } from 'path'
import { openFolderStepSchema } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const openFolderExecutor: StepExecutor = {
  type: 'openFolder',
  async execute(ctx, rawStep) {
    const step = openFolderStepSchema.parse(rawStep)
    const path = resolve(interpolateForFile(ctx, step.params.path))
    pathGuard.assertAllowed(path)
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `Klasör açılacak: ${path}`,
        details: {
          planned: [{ stepIndex: stepIndex(ctx), opType: 'openFolder', targetPath: path }],
          path
        }
      }
    }
    await ctx.launcher.openFolder(path)
    return { status: 'success', message: `Klasör açıldı: ${path}`, details: { path } }
  }
}
