import { resolve } from 'path'
import { openDocumentStepSchema } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const openDocumentExecutor: StepExecutor = {
  type: 'openDocument',
  async execute(ctx, rawStep) {
    const step = openDocumentStepSchema.parse(rawStep)
    const path = resolve(interpolateForFile(ctx, step.params.path))
    pathGuard.assertAllowed(path)
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `Belge açılacak: ${path}`,
        details: {
          planned: [{ stepIndex: stepIndex(ctx), opType: 'openDocument', targetPath: path }],
          path
        }
      }
    }
    await ctx.launcher.openDocument(path)
    return { status: 'success', message: `Belge açıldı: ${path}`, details: { path } }
  }
}
