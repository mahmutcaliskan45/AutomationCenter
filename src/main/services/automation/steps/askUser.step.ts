import { askUserStepSchema } from '../../../../shared/schemas/automation'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const askUserExecutor: StepExecutor = {
  type: 'askUser',
  async execute(ctx, rawStep) {
    const step = askUserStepSchema.parse(rawStep)
    const request = {
      title: interpolateForFile(ctx, step.params.title),
      message: interpolateForFile(ctx, step.params.message),
      ...(step.params.confirmText ? { confirmText: step.params.confirmText } : {}),
      ...(step.params.cancelText ? { cancelText: step.params.cancelText } : {})
    }
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `Kullanıcı onayı istenecek: ${request.title}`,
        details: { planned: [{ stepIndex: stepIndex(ctx), opType: 'askUser' }], request }
      }
    }
    const confirmed = await ctx.askUser(request)
    if (!confirmed) return { status: 'failed', message: 'Kullanıcı iptal etti' }
    return { status: 'success', message: 'Kullanıcı onayladı' }
  }
}
