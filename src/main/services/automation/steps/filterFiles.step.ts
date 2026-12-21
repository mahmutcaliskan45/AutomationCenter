import { filterFilesStepSchema } from '../../../../shared/schemas/automation'
import { matchesFileFilter } from '../../fileService'
import type { StepExecutor } from '../registry'
import { stepIndex } from './helpers'

export const filterFilesExecutor: StepExecutor = {
  type: 'filterFiles',
  async execute(ctx, rawStep) {
    const step = filterFilesStepSchema.parse(rawStep)
    const before = ctx.state.files.length
    const filtered = ctx.state.files.filter((entry) => matchesFileFilter(entry, step.params.filter))
    ctx.state.files = filtered
    return {
      status: 'success',
      message: `${filtered.length} / ${before} öğe filtrelendi`,
      details: {
        before,
        after: filtered.length,
        removed: before - filtered.length,
        stepIndex: stepIndex(ctx)
      }
    }
  }
}
