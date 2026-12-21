import { randomUUID } from 'crypto'
import { mkdir, rename, unlink, writeFile } from 'fs/promises'
import { dirname, resolve } from 'path'
import { reportStepSchema } from '../../../../shared/schemas/automation'
import * as pathGuard from '../../../infra/pathGuard'
import type { StepExecutor } from '../registry'
import { interpolateForFile, stepIndex } from './helpers'

function renderReport(data: Record<string, unknown>, format: 'json' | 'md' | 'txt'): string {
  if (format === 'json') return `${JSON.stringify(data, null, 2)}\n`
  const steps = Array.isArray(data.steps) ? (data.steps as Array<Record<string, unknown>>) : []
  if (format === 'md') {
    const lines = [
      '# Otomasyon raporu',
      '',
      `- Çalışma: ${String(data.runId)}`,
      `- Durum: ${String(data.status)}`,
      `- Süre: ${String(data.durationMs)} ms`,
      '',
      '## Değişkenler',
      '```json',
      JSON.stringify(data.variables, null, 2),
      '```'
    ]
    if (data.steps !== undefined) {
      lines.push('', '## Adımlar')
      for (const step of steps)
        lines.push(
          `- ${String(step.stepIndex)}. ${String(step.type)} — ${String(step.status)}${step.message ? `: ${String(step.message)}` : ''}`
        )
    }
    return `${lines.join('\n')}\n`
  }
  const lines = [
    'OTOMASYON RAPORU',
    `Çalışma: ${String(data.runId)}`,
    `Durum: ${String(data.status)}`,
    `Süre: ${String(data.durationMs)} ms`,
    `Değişkenler: ${JSON.stringify(data.variables)}`
  ]
  if (data.steps !== undefined) {
    lines.push('Adımlar:')
    for (const step of steps)
      lines.push(
        `${String(step.stepIndex)}. ${String(step.type)} — ${String(step.status)}${step.message ? `: ${String(step.message)}` : ''}`
      )
  }
  return `${lines.join('\n')}\n`
}

export const reportExecutor: StepExecutor = {
  type: 'report',
  async execute(ctx, rawStep) {
    const step = reportStepSchema.parse(rawStep)
    const outputPath = resolve(interpolateForFile(ctx, step.params.outputPath))
    pathGuard.assertAllowed(outputPath)
    const format = step.params.format ?? 'json'
    const data: Record<string, unknown> = {
      runId: ctx.runId,
      status: ctx.runStatus ?? 'running',
      startedAt: ctx.startedAt,
      durationMs: Date.now() - ctx.startedAt,
      variables: ctx.vars,
      ...(step.params.includeSteps === false ? {} : { steps: ctx.stepResults })
    }
    if (ctx.dryRun) {
      return {
        status: 'success',
        message: `Rapor yazılacak: ${outputPath}`,
        details: {
          planned: [{ stepIndex: stepIndex(ctx), opType: 'report', targetPath: outputPath }],
          outputPath,
          format
        }
      }
    }

    const tempPath = `${outputPath}.${randomUUID()}.tmp`
    pathGuard.assertAllowed(tempPath)
    await mkdir(dirname(outputPath), { recursive: true })
    try {
      await writeFile(tempPath, renderReport(data, format), { encoding: 'utf8', flag: 'wx' })
      await rename(tempPath, outputPath)
    } catch (error) {
      try {
        await unlink(tempPath)
      } catch {
        // Preserve the original write/rename error.
      }
      throw error
    }
    return {
      status: 'success',
      message: `Rapor kaydedildi: ${outputPath}`,
      details: { outputPath, format, runId: ctx.runId }
    }
  }
}
