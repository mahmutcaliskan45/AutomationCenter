import { waitStepSchema } from '../../../../shared/schemas/automation'
import type { StepExecutor } from '../registry'
import { AbortError } from '../context'
import { stepIndex } from './helpers'

function waitFor(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(new AbortError())
  if (milliseconds === 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const cleanup = (): void => signal.removeEventListener('abort', onAbort)
    const timer = setTimeout(() => {
      cleanup()
      resolve()
    }, milliseconds)
    const onAbort = (): void => {
      clearTimeout(timer)
      cleanup()
      reject(new AbortError())
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export const waitExecutor: StepExecutor = {
  type: 'wait',
  async execute(ctx, rawStep) {
    const step = waitStepSchema.parse(rawStep)
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `${step.params.milliseconds} ms bekleme planlandı`,
        details: {
          planned: [{ stepIndex: stepIndex(ctx), opType: 'wait' }],
          milliseconds: step.params.milliseconds
        }
      }
    }
    await waitFor(step.params.milliseconds, ctx.signal)
    return { status: 'success', message: `${step.params.milliseconds} ms beklendi` }
  }
}
