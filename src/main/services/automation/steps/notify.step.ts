import { notifyStepSchema } from '../../../../shared/schemas/automation'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const notifyExecutor: StepExecutor = {
  type: 'notify',
  async execute(ctx, rawStep) {
    const step = notifyStepSchema.parse(rawStep)
    const message = {
      title: interpolateForFile(ctx, step.params.title),
      message: interpolateForFile(ctx, step.params.message),
      level: step.params.level ?? 'info'
    }
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `Bildirim gösterilecek: ${message.title}`,
        details: {
          planned: [{ stepIndex: stepIndex(ctx), opType: 'notify' }],
          notification: message
        }
      }
    }
    ctx.notify(message)
    return { status: 'success', message: `Bildirim gönderildi: ${message.title}`, details: message }
  }
}
