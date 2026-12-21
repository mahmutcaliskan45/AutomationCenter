import { resolve } from 'path'
import { launchAppStepSchema } from '../../../../shared/schemas/automation'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const launchAppExecutor: StepExecutor = {
  type: 'launchApp',
  async execute(ctx, rawStep) {
    const step = launchAppStepSchema.parse(rawStep)
    const name = interpolateForFile(ctx, step.params.name)
    const requestedPath = step.params.path
      ? resolve(interpolateForFile(ctx, step.params.path))
      : name
    const check = await ctx.launcher.checkAppInstalled(requestedPath)
    if (!check.found || !check.resolvedPath) {
      const message = `Uygulama bulunamadı: ${requestedPath}`
      if (ctx.dryRun) {
        ctx.warnings.push(message)
        return {
          status: 'success',
          message,
          details: { found: false, requestedPath, stepIndex: stepIndex(ctx) }
        }
      }
      throw new Error(message)
    }
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `Uygulama başlatılabilir: ${check.resolvedPath}`,
        details: { found: true, resolvedPath: check.resolvedPath, args: step.params.args ?? [] }
      }
    }
    await ctx.launcher.launchApp(check.resolvedPath, step.params.args)
    return {
      status: 'success',
      message: `Uygulama başlatıldı: ${check.resolvedPath}`,
      details: { resolvedPath: check.resolvedPath }
    }
  }
}
