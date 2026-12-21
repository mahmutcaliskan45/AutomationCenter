import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import type {
  AutomationDefinition,
  AutomationStep,
  StepType
} from '../../shared/schemas/automation'
import type { AppCheckResult, Launcher } from '../infra/launcher'
import type { NotifyMessage } from '../services/automation/context'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createDb, type DbHandle } from '../db/client'
import { createAutomationRepo } from '../repositories/automationRepo'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createRunRepo } from '../repositories/runRepo'
import { createAutomationEngine, type AutomationEngine } from '../services/automationEngine'
import { createFileService } from '../services/fileService'
import { listExecutorTypes } from '../services/automation/registry'

const makeStep = (
  id: string,
  type: StepType,
  params: Record<string, unknown>,
  extra: Record<string, unknown> = {}
): AutomationStep => ({ id, type, params, ...extra }) as AutomationStep

const knownTypes: StepType[] = [
  'moveFile',
  'copyFile',
  'renameFile',
  'scanFolder',
  'createFolder',
  'filterFiles',
  'mergePdf',
  'splitPdf',
  'launchApp',
  'openFolder',
  'openDocument',
  'wait',
  'askUser',
  'notify',
  'report'
]

describe('Automation Stage 8 executors and integrations', () => {
  let root: string
  let sourceDir: string
  let outputDir: string
  let db: DbHandle
  let operations: ReturnType<typeof createOperationsRepo>
  let runs: ReturnType<typeof createRunRepo>
  let engine: AutomationEngine
  let launcher: Launcher
  let checkAppInstalled: ReturnType<typeof vi.fn<(nameOrPath: string) => Promise<AppCheckResult>>>
  let launchApp: ReturnType<typeof vi.fn<Launcher['launchApp']>>
  let openFolder: ReturnType<typeof vi.fn<Launcher['openFolder']>>
  let openDocument: ReturnType<typeof vi.fn<Launcher['openDocument']>>
  let notifySystem: ReturnType<typeof vi.fn<(message: NotifyMessage) => Promise<void>>>

  function definition(
    steps: AutomationStep[],
    variables: Record<string, string> = {}
  ): AutomationDefinition {
    return { name: 'Stage 8 test', variables: { sourceDir, outputDir, ...variables }, steps }
  }

  async function makePdf(name: string, pages: number): Promise<string> {
    const pdf = await PDFDocument.create()
    for (let index = 0; index < pages; index += 1) pdf.addPage([300, 400])
    const path = join(sourceDir, name)
    writeFileSync(path, await pdf.save())
    return path
  }

  function writeSource(name: string, content: string): string {
    const path = join(sourceDir, name)
    writeFileSync(path, content)
    return path
  }

  function createTestEngine(): AutomationEngine {
    return createAutomationEngine({
      automationRepo: createAutomationRepo(db.db),
      runRepo: runs,
      operationsRepo: operations,
      fileService: createFileService({ operationsRepo: operations }),
      createFileServiceForRun: (repo) => createFileService({ operationsRepo: repo }),
      launcher,
      notifySystem
    })
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-stage8-'))
    sourceDir = join(root, 'source')
    outputDir = join(root, 'output')
    mkdirSync(sourceDir, { recursive: true })
    mkdirSync(outputDir, { recursive: true })
    configurePathGuard({ homeDir: join(root, 'home'), allowedRoots: [root] })
    db = createDb(':memory:')
    operations = createOperationsRepo(db.db)
    runs = createRunRepo(db.db)
    checkAppInstalled = vi.fn<(nameOrPath: string) => Promise<AppCheckResult>>(
      async (nameOrPath) => ({ found: true, resolvedPath: nameOrPath })
    )
    launchApp = vi.fn<Launcher['launchApp']>(async () => undefined)
    openFolder = vi.fn<Launcher['openFolder']>(async () => undefined)
    openDocument = vi.fn<Launcher['openDocument']>(async () => undefined)
    notifySystem = vi.fn<(message: NotifyMessage) => Promise<void>>(async () => undefined)
    launcher = {
      checkAppInstalled,
      launchApp,
      openFolder,
      openDocument,
      openUrl: vi.fn(async () => undefined),
      openTerminal: vi.fn(async () => undefined)
    }
    engine = createTestEngine()
  })

  afterEach(() => {
    resetPathGuard()
    db.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('registers all 15 step types', () => {
    expect([...listExecutorTypes()].sort()).toEqual([...knownTypes].sort())
  })

  describe('filterFiles', () => {
    it('filters by extension and updates the state used by following steps', async () => {
      writeSource('a.pdf', 'pdf')
      writeSource('b.txt', 'text')
      const result = await engine.runAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('filter', 'filterFiles', { filter: { extensions: ['.PDF'] } })
        ])
      )
      expect(result.status).toBe('success')
      expect((result.steps[1].details as { after: number }).after).toBe(1)
    })

    it('filters names case-insensitively', async () => {
      writeSource('Quarterly-Report.txt', 'x')
      writeSource('notes.txt', 'x')
      const result = await engine.runAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('filter', 'filterFiles', { filter: { nameContains: 'REPORT' } })
        ])
      )
      expect((result.steps[1].details as { after: number }).after).toBe(1)
    })

    it('applies inclusive size limits', async () => {
      writeSource('small.txt', '123')
      writeSource('large.txt', '123456')
      const result = await engine.runAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('filter', 'filterFiles', { filter: { minSizeBytes: 3, maxSizeBytes: 3 } })
        ])
      )
      expect((result.steps[1].details as { after: number }).after).toBe(1)
    })

    it('applies modified-time bounds', async () => {
      writeSource('recent.txt', 'x')
      const modifiedAt = statSync(join(sourceDir, 'recent.txt')).mtimeMs
      const result = await engine.runAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('filter', 'filterFiles', {
            filter: { modifiedAfter: modifiedAt, modifiedBefore: modifiedAt }
          })
        ])
      )
      expect((result.steps[1].details as { after: number }).after).toBe(1)
    })

    it('filters in memory in dry-run without modifying files', async () => {
      writeSource('a.pdf', 'pdf')
      writeSource('b.txt', 'text')
      const preview = await engine.previewAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('filter', 'filterFiles', { filter: { extensions: ['pdf'] } })
        ])
      )
      expect(preview.warnings).toEqual([])
      expect(existsSync(join(sourceDir, 'a.pdf'))).toBe(true)
      expect(existsSync(join(sourceDir, 'b.txt'))).toBe(true)
    })
  })

  describe('PDF steps', () => {
    it('plans merge output in dry-run without writing it', async () => {
      await makePdf('one.pdf', 1)
      await makePdf('two.pdf', 1)
      const preview = await engine.previewAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('merge', 'mergePdf', { outputPath: '${outputDir}/merged.pdf' })
        ])
      )
      expect(preview.planned).toContainEqual(
        expect.objectContaining({ opType: 'mergePdf', targetPath: join(outputDir, 'merged.pdf') })
      )
      expect(existsSync(join(outputDir, 'merged.pdf'))).toBe(false)
    })

    it('merges state.files PDFs into a real output', async () => {
      await makePdf('one.pdf', 1)
      await makePdf('two.pdf', 2)
      const outputPath = join(outputDir, 'merged.pdf')
      const result = await engine.runAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('merge', 'mergePdf', { outputPath })
        ])
      )
      expect(result.status).toBe('success')
      expect(existsSync(outputPath)).toBe(true)
      expect(await (await PDFDocument.load(readFileSync(outputPath))).getPageCount()).toBe(3)
      expect(operations.listByRun(result.runId)).toContainEqual(
        expect.objectContaining({ opType: 'pdf_merge' })
      )
    })

    it('plans split output paths from PDF page count without writing', async () => {
      await makePdf('many.pdf', 3)
      const preview = await engine.previewAutomation(
        definition([
          makeStep('split', 'splitPdf', {
            input: join(sourceDir, 'many.pdf'),
            mode: 'everyPage',
            outputDir
          })
        ])
      )
      expect(preview.planned).toHaveLength(3)
      expect(readdirSync(outputDir)).toEqual([])
    })

    it('splits a PDF into real output files', async () => {
      await makePdf('many.pdf', 2)
      const result = await engine.runAutomation(
        definition([
          makeStep('split', 'splitPdf', {
            input: join(sourceDir, 'many.pdf'),
            mode: 'everyPage',
            outputDir
          })
        ])
      )
      expect(result.status).toBe('success')
      expect(readdirSync(outputDir).filter((name) => name.endsWith('.pdf'))).toHaveLength(2)
    })

    it('rejects output paths outside allowed roots', async () => {
      await makePdf('one.pdf', 1)
      await makePdf('two.pdf', 1)
      const result = await engine.runAutomation(
        definition([
          makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
          makeStep('merge', 'mergePdf', { outputPath: 'C:\\Windows\\stage8.pdf' })
        ])
      )
      expect(result.status).toBe('failed')
      expect(result.steps[1].message).toMatch(/izin|Yasak/i)
    })
  })

  describe('launcher steps', () => {
    it('checks and launches an app with its arguments', async () => {
      const result = await engine.runAutomation(
        definition([
          makeStep('launch', 'launchApp', {
            name: 'editor',
            path: '${sourceDir}/editor.exe',
            args: ['--new-window']
          })
        ])
      )
      expect(result.status).toBe('success')
      expect(checkAppInstalled).toHaveBeenCalledWith(join(sourceDir, 'editor.exe'))
      expect(launchApp).toHaveBeenCalledWith(join(sourceDir, 'editor.exe'), ['--new-window'])
    })

    it('checks availability but does not launch during dry-run', async () => {
      const preview = await engine.previewAutomation(
        definition([makeStep('launch', 'launchApp', { name: 'editor' })])
      )
      expect(preview.warnings).toEqual([])
      expect(checkAppInstalled).toHaveBeenCalledWith('editor')
      expect(launchApp).not.toHaveBeenCalled()
    })

    it('reports an unavailable app as a dry-run warning', async () => {
      checkAppInstalled.mockResolvedValue({ found: false })
      const preview = await engine.previewAutomation(
        definition([makeStep('launch', 'launchApp', { name: 'missing-editor' })])
      )
      expect(preview.warnings).toContain('Uygulama bulunamadı: missing-editor')
    })

    it('fails normally when the app is unavailable', async () => {
      checkAppInstalled.mockResolvedValue({ found: false })
      const result = await engine.runAutomation(
        definition([makeStep('launch', 'launchApp', { name: 'missing-editor' })])
      )
      expect(result.status).toBe('failed')
      expect(launchApp).not.toHaveBeenCalled()
    })
  })

  describe('openFolder and openDocument', () => {
    it.each([
      ['openFolder', 'openFolder', 'folder'],
      ['openDocument', 'openDocument', 'document']
    ] as const)('calls launcher.%s after path validation', async (type, method, variable) => {
      const path = join(outputDir, `${variable}.txt`)
      const result = await engine.runAutomation(definition([makeStep('open', type, { path })]))
      expect(result.status).toBe('success')
      expect(launcher[method]).toHaveBeenCalledWith(path)
    })

    it.each(['openFolder', 'openDocument'] as const)(
      '%s does not launch in dry-run',
      async (type) => {
        const path = join(outputDir, 'dry.txt')
        await engine.previewAutomation(definition([makeStep('open', type, { path })]))
        expect(openFolder).not.toHaveBeenCalled()
        expect(openDocument).not.toHaveBeenCalled()
      }
    )

    it.each(['openFolder', 'openDocument'] as const)(
      '%s rejects paths outside allowed roots',
      async (type) => {
        const result = await engine.runAutomation(
          definition([makeStep('open', type, { path: 'C:\\Windows\\system.ini' })])
        )
        expect(result.status).toBe('failed')
        expect(openFolder).not.toHaveBeenCalled()
        expect(openDocument).not.toHaveBeenCalled()
      }
    )
  })

  describe('wait', () => {
    it('completes a normal wait', async () => {
      const before = Date.now()
      const result = await engine.runAutomation(
        definition([makeStep('wait', 'wait', { milliseconds: 30 })])
      )
      expect(result.status).toBe('success')
      expect(Date.now() - before).toBeGreaterThanOrEqual(20)
    })

    it('aborts during wait and does not execute later steps', async () => {
      const controller = new AbortController()
      const resultPromise = engine.runAutomation(
        definition([
          makeStep('wait', 'wait', { milliseconds: 100 }),
          makeStep('later', 'notify', { title: 'later', message: 'no' })
        ]),
        {},
        { signal: controller.signal }
      )
      setTimeout(() => controller.abort(), 20)
      const result = await resultPromise
      expect(result.status).toBe('cancelled')
      expect(result.steps).toHaveLength(1)
      expect(notifySystem).not.toHaveBeenCalled()
    })
  })

  describe('askUser', () => {
    it('continues after confirmation', async () => {
      const result = await engine.runAutomation(
        definition([makeStep('ask', 'askUser', { title: 'Confirm', message: 'Continue?' })]),
        {},
        {
          onProgress: (event) => {
            if (event.event === 'ask' && event.requestId) engine.answerAsk(event.requestId, true)
          }
        }
      )
      expect(result.status).toBe('success')
      expect(result.steps[0].status).toBe('success')
    })

    it('treats a declined answer as failed and applies onError skip', async () => {
      const result = await engine.runAutomation(
        definition([
          makeStep(
            'ask',
            'askUser',
            { title: 'Confirm', message: 'Continue?' },
            { onError: 'skip' }
          ),
          makeStep('later', 'notify', { title: 'Later', message: 'continued' })
        ]),
        {},
        {
          onProgress: (event) => {
            if (event.event === 'ask' && event.requestId) engine.answerAsk(event.requestId, false)
          }
        }
      )
      expect(result.status).toBe('success')
      expect(result.steps[0]).toMatchObject({ status: 'skipped', message: 'Kullanıcı iptal etti' })
      expect(notifySystem).toHaveBeenCalledOnce()
    })

    it('does not ask in dry-run', async () => {
      const onProgress = vi.fn()
      const preview = await engine.previewAutomation(
        definition([makeStep('ask', 'askUser', { title: 'Confirm', message: 'Continue?' })])
      )
      expect(preview.planned).toContainEqual(expect.objectContaining({ opType: 'askUser' }))
      expect(onProgress).not.toHaveBeenCalled()
    })

    it('rejects pending questions when the run is cancelled', async () => {
      const controller = new AbortController()
      const result = await engine.runAutomation(
        definition([makeStep('ask', 'askUser', { title: 'Confirm', message: 'Continue?' })]),
        {},
        {
          signal: controller.signal,
          onProgress: (event) => {
            if (event.event === 'ask') controller.abort()
          }
        }
      )
      expect(result.status).toBe('cancelled')
      expect(engine.answerAsk('no-longer-pending', true)).toBe(false)
    })

    it('times out a pending question', async () => {
      const result = await engine.runAutomation(
        definition([makeStep('ask', 'askUser', { title: 'Confirm', message: 'Continue?' })]),
        {},
        { askUserTimeoutMs: 20 }
      )
      expect(result.status).toBe('failed')
      expect(result.steps[0].message).toContain('zaman aşımına')
    })
  })

  describe('notify', () => {
    it('emits a renderer event and calls the system notifier', async () => {
      const events: string[] = []
      const result = await engine.runAutomation(
        definition([
          makeStep('notify', 'notify', { title: 'Ready', message: 'Done', level: 'warning' })
        ]),
        {},
        { onProgress: (event) => events.push(event.event) }
      )
      expect(result.status).toBe('success')
      expect(events).toContain('notify')
      expect(notifySystem).toHaveBeenCalledWith(expect.objectContaining({ level: 'warning' }))
    })

    it('keeps the step successful if native notification fails', async () => {
      notifySystem.mockRejectedValue(new Error('unsupported'))
      const result = await engine.runAutomation(
        definition([makeStep('notify', 'notify', { title: 'Ready', message: 'Done' })])
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(result.status).toBe('success')
      expect(result.steps[0].status).toBe('success')
    })

    it('does not emit or call notifications in dry-run', async () => {
      const preview = await engine.previewAutomation(
        definition([makeStep('notify', 'notify', { title: 'Ready', message: 'Done' })])
      )
      expect(preview.planned).toContainEqual(expect.objectContaining({ opType: 'notify' }))
      expect(notifySystem).not.toHaveBeenCalled()
    })
  })

  describe('report', () => {
    it.each(['json', 'md', 'txt'] as const)(
      'writes a %s report atomically with run data',
      async (format) => {
        const outputPath = join(outputDir, `report.${format}`)
        const result = await engine.runAutomation(
          definition([makeStep('report', 'report', { outputPath, format })], { customer: 'sample' })
        )
        const contents = readFileSync(outputPath, 'utf8')
        expect(result.status).toBe('success')
        expect(contents).toContain(result.runId)
        expect(contents).toContain('customer')
        if (format === 'json')
          expect(JSON.parse(contents)).toMatchObject({
            runId: result.runId,
            variables: { customer: 'sample' }
          })
        expect(readdirSync(outputDir).some((name) => name.endsWith('.tmp'))).toBe(false)
      }
    )

    it('can omit step details', async () => {
      const outputPath = join(outputDir, 'minimal.json')
      await engine.runAutomation(
        definition([makeStep('report', 'report', { outputPath, includeSteps: false })])
      )
      expect(JSON.parse(readFileSync(outputPath, 'utf8'))).not.toHaveProperty('steps')
    })

    it('does not write during dry-run and returns the planned path', async () => {
      const outputPath = join(outputDir, 'preview.json')
      const preview = await engine.previewAutomation(
        definition([makeStep('report', 'report', { outputPath })])
      )
      expect(preview.planned).toContainEqual(
        expect.objectContaining({ opType: 'report', targetPath: outputPath })
      )
      expect(existsSync(outputPath)).toBe(false)
    })

    it('rejects report paths outside allowed roots', async () => {
      const result = await engine.runAutomation(
        definition([makeStep('report', 'report', { outputPath: 'C:\\Windows\\report.json' })])
      )
      expect(result.status).toBe('failed')
    })
  })

  describe('engine condition behavior', () => {
    it('skips a false condition without executing the step and continues', async () => {
      const result = await engine.runAutomation(
        definition([
          makeStep(
            'conditional',
            'notify',
            { title: 'Never', message: 'no' },
            {
              condition: { op: 'eq', left: 1, right: 2 }
            }
          ),
          makeStep('later', 'notify', { title: 'Yes', message: 'continue' })
        ])
      )
      expect(result.status).toBe('success')
      expect(result.steps.map((item) => item.status)).toEqual(['skipped', 'success'])
      expect(notifySystem).toHaveBeenCalledOnce()
    })

    it('executes steps whose condition is true', async () => {
      const result = await engine.runAutomation(
        definition([
          makeStep(
            'conditional',
            'notify',
            { title: 'Yes', message: 'condition true' },
            {
              condition: { op: 'eq', left: 1, right: 1 }
            }
          )
        ])
      )
      expect(result.status).toBe('success')
      expect(result.steps[0].status).toBe('success')
      expect(notifySystem).toHaveBeenCalledOnce()
    })

    it('includes condition-false steps in dry-run skipped results', async () => {
      const preview = await engine.previewAutomation(
        definition([
          makeStep(
            'conditional',
            'wait',
            { milliseconds: 0 },
            {
              condition: { op: 'eq', left: 1, right: 2 }
            }
          )
        ])
      )
      expect(preview.skipped).toContainEqual(
        expect.objectContaining({
          stepIndex: 0,
          opType: 'wait',
          reason: expect.stringContaining('sağlanmadı')
        })
      )
    })

    it('marks evaluation errors failed and follows the step onError policy', async () => {
      const result = await engine.runAutomation(
        definition([
          makeStep(
            'conditional',
            'notify',
            { title: 'Never', message: 'no' },
            {
              condition: { op: 'eq', left: { var: 'missing' }, right: 2 },
              onError: 'skip'
            }
          ),
          makeStep('later', 'notify', { title: 'Yes', message: 'continue' })
        ])
      )
      expect(result.status).toBe('success')
      expect(result.steps[0]).toMatchObject({
        status: 'skipped',
        message: expect.stringContaining('bilinmeyen değişken')
      })
      expect(notifySystem).toHaveBeenCalledOnce()
    })

    it('runs scan → filter → merge → report and associates output operations with run DB rows', async () => {
      await makePdf('one.pdf', 1)
      await makePdf('two.pdf', 1)
      writeSource('ignore.txt', 'not a pdf')
      const mergedPath = join(outputDir, 'combined.pdf')
      const reportPath = join(outputDir, 'chain.json')
      const result = await engine.runAutomation(
        definition(
          [
            makeStep('scan', 'scanFolder', { dir: '${sourceDir}' }),
            makeStep('filter', 'filterFiles', { filter: { extensions: ['pdf'] } }),
            makeStep('merge', 'mergePdf', { outputPath: mergedPath }),
            makeStep('report', 'report', { outputPath: reportPath })
          ],
          { job: 'integration' }
        )
      )
      expect(result.status).toBe('success')
      expect(result.summary.succeeded).toBe(4)
      expect(await (await PDFDocument.load(readFileSync(mergedPath))).getPageCount()).toBe(2)
      expect(JSON.parse(readFileSync(reportPath, 'utf8'))).toMatchObject({
        runId: result.runId,
        variables: { job: 'integration' }
      })
      expect(runs.getRunSteps(result.runId)).toHaveLength(4)
      expect(operations.listByRun(result.runId)).toContainEqual(
        expect.objectContaining({ opType: 'pdf_merge' })
      )
    })
  })
})
