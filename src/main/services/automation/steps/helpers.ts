import { basename, dirname, extname, resolve } from 'path'
import type { AutomationStep } from '../../../../shared/schemas/automation'
import type { FileEntry } from '../../../../shared/schemas/fileOperations'
import * as pathGuard from '../../../infra/pathGuard'
import type { ExecutionContext } from '../context'
import { variablesForFile, interpolate } from '../variables'

export function stepIndex(ctx: ExecutionContext): number {
  return ctx.stepIndex ?? 0
}

export function interpolateForFile(
  ctx: ExecutionContext,
  template: string,
  file?: FileEntry,
  targetDir?: string
): string {
  const warnings: string[] = []
  const vars = file
    ? variablesForFile(ctx.vars, file, targetDir)
    : { ...ctx.vars, ...(targetDir ? { targetDir } : {}) }
  const result = interpolate(template, vars, warnings)
  for (const warning of warnings) {
    ctx.warnings.push(warning)
    ctx.log('warn', warning, { stepIndex: stepIndex(ctx) })
  }
  return result
}

export function selectedSourcePaths(ctx: ExecutionContext, step: AutomationStep): string[] {
  if ('sources' in step.params && step.params.sources) {
    return step.params.sources.map((source) => resolve(interpolateForFile(ctx, source)))
  }
  return ctx.state.files.map((file) => file.path)
}

export async function resolveFileEntry(ctx: ExecutionContext, path: string): Promise<FileEntry> {
  const resolvedPath = resolve(path)
  const existing = ctx.state.files.find(
    (file) => resolve(file.path).toLowerCase() === resolvedPath.toLowerCase()
  )
  if (existing) return existing
  pathGuard.assertAllowed(resolvedPath)
  const entries = await ctx.fileService.scanFolder(dirname(resolvedPath))
  const found = entries.find(
    (file) => resolve(file.path).toLowerCase() === resolvedPath.toLowerCase()
  )
  return (
    found ?? {
      path: resolvedPath,
      name: basename(resolvedPath),
      ext: extname(resolvedPath).replace(/^\./, '').toLowerCase(),
      size: 0,
      modifiedAt: Date.now(),
      isDirectory: false
    }
  )
}
