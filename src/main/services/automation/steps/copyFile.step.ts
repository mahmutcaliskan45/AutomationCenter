import { copyFileStepSchema } from '../../../../shared/schemas/automation'
import type { PlannedOp, SkipOp } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor, StepOutcome } from '../registry'
import { AbortError } from '../context'
import { interpolateForFile, resolveFileEntry, selectedSourcePaths, stepIndex } from './helpers'

export const copyFileExecutor: StepExecutor = {
  type: 'copyFile',
  async execute(ctx, rawStep): Promise<StepOutcome> {
    const step = copyFileStepSchema.parse(rawStep)
    const planned: PlannedOp[] = []
    const skipped: SkipOp[] = []
    const operations: NonNullable<StepOutcome['operations']> = []
    const errors: string[] = []
    const warnings: string[] = []
    const sources = selectedSourcePaths(ctx, step)
    if (sources.length === 0) return { status: 'failed', message: 'Kopyalanacak kaynak bulunamadı' }
    for (const source of sources) {
      if (ctx.signal.aborted) throw new AbortError()
      try {
        pathGuard.assertAllowed(source)
        const entry = await resolveFileEntry(ctx, source)
        const targetDir = interpolateForFile(ctx, step.params.targetDir, entry)
        pathGuard.assertAllowed(targetDir)
        const options = {
          overwrite: step.params.overwrite ?? 'rename',
          createTargetIfMissing: true,
          preserveTimestamps: step.params.preserveTimestamps ?? true
        }
        if (ctx.dryRun) {
          const preview = await ctx.fileService.previewCopy([source], targetDir, options)
          planned.push(
            ...preview.planned.map((op) => ({
              stepIndex: stepIndex(ctx),
              opType: 'copy' as const,
              sourcePath: op.sourcePath,
              targetPath: op.targetPath,
              reason: op.reason
            }))
          )
          skipped.push(
            ...preview.skipped.map((op) => ({
              stepIndex: stepIndex(ctx),
              opType: 'copyFile' as const,
              sourcePath: op.sourcePath,
              ...(op.targetPath ? { targetPath: op.targetPath } : {}),
              reason: op.reason
            }))
          )
          warnings.push(...preview.warnings)
          for (const warning of preview.warnings)
            ctx.log('warn', warning, { stepIndex: stepIndex(ctx) })
        } else {
          const result = await ctx.fileService.copy([source], targetDir, options)
          if (!result.ok) throw new Error(result.error)
          operations.push(...result.results.operations)
          if (result.results.failed > 0)
            throw new Error(
              result.results.operations.find((op) => op.status === 'failed')?.message ??
                'Kopyalama başarısız'
            )
          skipped.push(
            ...result.results.operations
              .filter((op) => op.status === 'skipped')
              .map((op) => ({
                stepIndex: stepIndex(ctx),
                opType: 'copyFile' as const,
                sourcePath: op.sourcePath,
                targetPath: op.targetPath,
                reason: op.message ?? 'Atlandı'
              }))
          )
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Kopyalama başarısız'
        errors.push(`${source}: ${message}`)
        ctx.state.lastError = message
        if (step.onError === 'stop') break
      }
    }
    const details = { planned, skipped, operations, errors, warnings }
    return {
      status: errors.length ? 'failed' : skipped.length && !planned.length ? 'skipped' : 'success',
      message: errors[0] ?? `${planned.length || operations.length} kopyalama planlandı/tamamlandı`,
      details,
      operations
    }
  }
}
