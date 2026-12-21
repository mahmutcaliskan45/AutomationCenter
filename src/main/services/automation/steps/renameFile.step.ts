import { basename, dirname, extname, join } from 'path'
import { fileNameSchema } from '../../../../shared/schemas/fileOperations'
import { renameFileStepSchema } from '../../../../shared/schemas/automation'
import type { PlannedOp, SkipOp } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor, StepOutcome } from '../registry'
import { AbortError } from '../context'
import { interpolateForFile, resolveFileEntry, selectedSourcePaths, stepIndex } from './helpers'

export const renameFileExecutor: StepExecutor = {
  type: 'renameFile',
  async execute(ctx, rawStep): Promise<StepOutcome> {
    const step = renameFileStepSchema.parse(rawStep)
    const planned: PlannedOp[] = []
    const skipped: SkipOp[] = []
    const operations: NonNullable<StepOutcome['operations']> = []
    const errors: string[] = []
    const reservedTargets = new Set<string>()
    const sources = selectedSourcePaths(ctx, step)
    if (sources.length === 0)
      return { status: 'failed', message: 'Yeniden adlandırılacak kaynak bulunamadı' }
    for (const [index, source] of sources.entries()) {
      if (ctx.signal.aborted) throw new AbortError()
      try {
        pathGuard.assertAllowed(source)
        const entry = await resolveFileEntry(ctx, source)
        const template = interpolateForFile(ctx, step.params.pattern, entry)
        const stem = template.includes('{n}')
          ? template.replaceAll('{n}', String(index + 1).padStart(3, '0'))
          : template
        const extension = entry.isDirectory ? '' : extname(entry.name)
        const name = extname(stem) || !extension ? stem : `${stem}${extension}`
        const validatedName = fileNameSchema.parse(name)
        const targetPath = join(dirname(source), validatedName)
        pathGuard.assertAllowed(targetPath)
        if (ctx.dryRun) {
          const targetKey = targetPath.toLowerCase()
          if (reservedTargets.has(targetKey)) {
            skipped.push({
              stepIndex: stepIndex(ctx),
              opType: 'renameFile',
              sourcePath: source,
              targetPath,
              reason: 'Birden fazla kaynak aynı hedef adı üretiyor'
            })
            continue
          }
          reservedTargets.add(targetKey)
          if (targetPath.toLowerCase() === source.toLowerCase()) {
            skipped.push({
              stepIndex: stepIndex(ctx),
              opType: 'renameFile',
              sourcePath: source,
              targetPath,
              reason: 'Yeni ad kaynakla aynı'
            })
            continue
          }
          const siblings = await ctx.fileService.scanFolder(dirname(source))
          if (siblings.some((item) => item.path.toLowerCase() === targetPath.toLowerCase())) {
            skipped.push({
              stepIndex: stepIndex(ctx),
              opType: 'renameFile',
              sourcePath: source,
              targetPath,
              reason: 'Hedef zaten mevcut'
            })
            continue
          }
          planned.push({
            stepIndex: stepIndex(ctx),
            opType: 'rename',
            sourcePath: source,
            targetPath
          })
        } else {
          const result = await ctx.fileService.renameExact([source], [basename(targetPath)])
          if (!result.ok) throw new Error(result.error)
          operations.push(...result.results.operations)
          if (result.results.failed > 0)
            throw new Error(
              result.results.operations.find((op) => op.status === 'failed')?.message ??
                'Yeniden adlandırma başarısız'
            )
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Yeniden adlandırma başarısız'
        errors.push(`${source}: ${message}`)
        ctx.state.lastError = message
        if (step.onError === 'stop') break
      }
    }
    return {
      status: errors.length
        ? 'failed'
        : skipped.length && !planned.length && !operations.length
          ? 'skipped'
          : 'success',
      message:
        errors[0] ??
        `${planned.length || operations.length} yeniden adlandırma planlandı/tamamlandı`,
      details: { planned, skipped, operations, errors },
      operations
    }
  }
}
