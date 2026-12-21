import { basename, dirname, resolve } from 'path'
import { createFolderStepSchema } from '../../../../shared/schemas/automation'
import { fileNameSchema } from '../../../../shared/schemas/fileOperations'
import type { PlannedOp, SkipOp } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor, StepOutcome } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

export const createFolderExecutor: StepExecutor = {
  type: 'createFolder',
  async execute(ctx, rawStep): Promise<StepOutcome> {
    const step = createFolderStepSchema.parse(rawStep)
    const path = resolve(interpolateForFile(ctx, step.params.path))
    pathGuard.assertAllowed(path)
    const name = fileNameSchema.parse(basename(path))
    const parent = dirname(path)
    const planned: PlannedOp[] = []
    const skipped: SkipOp[] = []
    if (ctx.dryRun) {
      const existing = await ctx.fileService.scanFolder(parent).catch(() => [])
      if (existing.some((entry) => entry.path.toLowerCase() === path.toLowerCase())) {
        skipped.push({
          stepIndex: stepIndex(ctx),
          opType: 'createFolder',
          targetPath: path,
          reason: 'Klasör zaten mevcut'
        })
        return { status: 'skipped', message: 'Klasör zaten mevcut', details: { planned, skipped } }
      }
      planned.push({ stepIndex: stepIndex(ctx), opType: 'createFolder', targetPath: path })
      return {
        status: 'success',
        message: `Klasör oluşturulacak: ${path}`,
        details: { planned, skipped }
      }
    }
    const result = await ctx.fileService.createFolder(parent, name)
    if (!result.ok) {
      ctx.state.lastError = result.error
      return { status: 'failed', message: result.error, details: { path } }
    }
    return {
      status: 'success',
      message: `Klasör oluşturuldu: ${result.path}`,
      details: { path: result.path },
      operations: [
        { opType: 'createFolder', sourcePath: parent, targetPath: result.path, status: 'success' }
      ]
    }
  }
}
