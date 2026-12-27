import { useCallback, useEffect, useState } from 'react'
import { Plus, Square, Trash2 } from 'lucide-react'
import type {
  AutomationDefinition,
  AutomationDryRunResult,
  AutomationRunEvent,
  RunResult
} from '../../../../shared/schemas/automation'
import {
  AUTOMATION_TEMPLATES,
  cloneTemplateDefinition
} from '../../../../shared/automationTemplates'
import type { I18nKey } from '../../../../shared/i18n'
import { Button } from '@renderer/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'
import { Badge } from '@renderer/components/ui/badge'
import {
  Dialog,
  DialogBody,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { useTranslation, type TranslateFn } from '@renderer/hooks/useTranslation'
import { AutomationEditor } from './AutomationEditor'

/** Şablon kartlarının görünen metinleri; DB/şablon tanımı TR kalsa da UI aktif dille gösterilir. */
const TEMPLATE_KEYS: Record<
  string,
  { name: I18nKey; description: I18nKey; category: I18nKey }
> = {
  'downloads-organize': {
    name: 'templates.downloadsOrganize.name',
    description: 'templates.downloadsOrganize.description',
    category: 'templates.categories.files'
  },
  'merge-pdfs': {
    name: 'templates.mergePdfs.name',
    description: 'templates.mergePdfs.description',
    category: 'templates.categories.pdf'
  },
  'daily-backup': {
    name: 'templates.dailyBackup.name',
    description: 'templates.dailyBackup.description',
    category: 'templates.categories.files'
  },
  'project-ready': {
    name: 'templates.projectReady.name',
    description: 'templates.projectReady.description',
    category: 'templates.categories.work'
  }
}

function createNewDefinition(t: TranslateFn): AutomationDefinition {
  return {
    name: t('automations.new.name'),
    description: '',
    variables: { sourceDir: '', targetDir: '' },
    steps: [{ id: 'scan-1', type: 'scanFolder', params: { dir: '${sourceDir}', recursive: false } }]
  }
}

export function AutomationsPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [automations, setAutomations] = useState<AutomationDefinition[]>([])
  const [selectedId, setSelectedId] = useState<string>()
  const [definition, setDefinition] = useState<AutomationDefinition>(() =>
    createNewDefinition(t)
  )
  const [baseline, setBaseline] = useState<AutomationDefinition>(() => createNewDefinition(t))
  const [preview, setPreview] = useState<AutomationDryRunResult | null>(null)
  const [result, setResult] = useState<RunResult | null>(null)
  const [events, setEvents] = useState<AutomationRunEvent[]>([])
  const [stepStatuses, setStepStatuses] = useState<
    Record<number, 'pending' | 'running' | 'success' | 'failed' | 'skipped'>
  >({})
  const [activeRunId, setActiveRunId] = useState<string>()
  const [askEvent, setAskEvent] = useState<AutomationRunEvent | null>(null)
  const [notice, setNotice] = useState<AutomationRunEvent | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const refresh = useCallback(async () => {
    const response = await window.api.automations.list()
    if (!response.ok) setError(response.error)
    else setAutomations(response.data.filter((item) => !item.id?.startsWith('template:')))
  }, [])

  useEffect(() => {
    void window.api.automations.list().then((response) => {
      if (!response.ok) setError(response.error)
      else setAutomations(response.data.filter((item) => !item.id?.startsWith('template:')))
    })
  }, [])
  useEffect(
    () =>
      window.api.automations.onRunEvent((event) => {
        setEvents((current) => [...current.slice(-199), event])
        if (event.event === 'run:started') setActiveRunId(event.runId)
        if (event.event === 'run:finished') {
          setActiveRunId(undefined)
          setAskEvent(null)
          if (event.result) setResult(event.result)
        }
        if (event.event === 'ask') setAskEvent(event)
        if (event.event === 'notify') setNotice(event)
        if (event.stepIndex !== undefined && event.event === 'step:started')
          setStepStatuses((current) => ({ ...current, [event.stepIndex!]: 'running' }))
        if (event.stepIndex !== undefined && event.event === 'step:finished')
          setStepStatuses((current) => ({
            ...current,
            [event.stepIndex!]:
              event.status === 'skipped'
                ? 'skipped'
                : event.status === 'failed'
                  ? 'failed'
                  : 'success'
          }))
      }),
    []
  )
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function clone(value: AutomationDefinition): AutomationDefinition {
    return JSON.parse(JSON.stringify(value)) as AutomationDefinition
  }
  function load(value: AutomationDefinition): void {
    const copy = clone(value)
    setSelectedId(value.id)
    setDefinition(copy)
    setBaseline(clone(copy))
    setPreview(null)
    setResult(null)
    setEvents([])
    setStepStatuses({})
    setError(undefined)
  }
  function createNew(): void {
    const copy = clone(createNewDefinition(t))
    setSelectedId(undefined)
    setDefinition(copy)
    setBaseline(clone(copy))
    setPreview(null)
    setResult(null)
    setEvents([])
    setStepStatuses({})
    setError(undefined)
  }
  function fromTemplate(index: number): void {
    const template = AUTOMATION_TEMPLATES[index]
    const keys = TEMPLATE_KEYS[template.key]
    const cloned = cloneTemplateDefinition(template, crypto.randomUUID())
    cloned.id = undefined
    if (keys) {
      // Kopyanın adı/açıklaması o anki dilin gösterimiyle kaydedilir (kabul edilen davranış).
      cloned.name = t(keys.name)
      cloned.description = t(keys.description)
    }
    load(cloned)
  }
  const dirty = JSON.stringify(definition) !== JSON.stringify(baseline)

  async function save(): Promise<void> {
    setError(undefined)
    setBusy(true)
    try {
      const response = selectedId
        ? await window.api.automations.update(selectedId, definition)
        : await window.api.automations.create(definition)
      if (!response.ok) throw new Error(response.error)
      load(response.data)
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('automations.page.error.save'))
    } finally {
      setBusy(false)
    }
  }

  async function previewRun(): Promise<void> {
    setBusy(true)
    setError(undefined)
    setPreview(null)
    try {
      const response = await window.api.automations.preview(definition, definition.variables)
      if (!response.ok) throw new Error(response.error)
      setPreview(response.data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('automations.page.error.preview'))
    } finally {
      setBusy(false)
    }
  }

  async function run(): Promise<void> {
    setBusy(true)
    setError(undefined)
    setResult(null)
    setEvents([])
    setStepStatuses({})
    try {
      const response = await window.api.automations.run(definition, definition.variables)
      if (!response.ok) throw new Error(response.error)
      setResult(response.data)
      setActiveRunId(undefined)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('automations.page.error.run'))
    } finally {
      setBusy(false)
    }
  }

  async function cancel(): Promise<void> {
    if (!activeRunId) return
    const response = await window.api.automations.cancel(activeRunId)
    if (!response.ok) setError(response.error)
  }
  async function deleteAutomation(): Promise<void> {
    if (!selectedId) return
    const response = await window.api.automations.delete(selectedId)
    if (!response.ok) setError(response.error)
    else {
      setDeleteOpen(false)
      createNew()
      await refresh()
    }
  }
  async function answerAsk(confirmed: boolean): Promise<void> {
    const requestId = askEvent?.requestId
    setAskEvent(null)
    if (!requestId) return
    const response = await window.api.automations.answerAsk(requestId, confirmed)
    if (!response.ok) setError(response.error)
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t('automations.page.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('automations.page.subtitle')}</p>
        </div>
        <Button variant="outline" onClick={createNew}>
          <Plus /> {t('automations.page.new')}
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('automations.page.saved.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {automations.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  {t('automations.page.saved.empty')}
                </p>
              )}
              {automations.map((automation) => (
                <Button
                  key={automation.id}
                  type="button"
                  variant={selectedId === automation.id ? 'secondary' : 'ghost'}
                  className="w-full justify-between"
                  onClick={() => load(automation)}
                >
                  <span className="truncate">{automation.name}</span>
                  {selectedId === automation.id && (
                    <Badge variant="outline">{t('automations.page.saved.selected')}</Badge>
                  )}
                </Button>
              ))}
            </CardContent>
          </Card>
          {selectedId && (
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 /> {t('automations.page.delete')}
            </Button>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('automations.page.templates.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {AUTOMATION_TEMPLATES.map((template, index) => {
                const keys = TEMPLATE_KEYS[template.key]
                return (
                  <Button
                    key={template.key}
                    type="button"
                    variant="ghost"
                    className="h-auto w-full flex-col items-start py-2 text-left"
                    onClick={() => fromTemplate(index)}
                  >
                    <span className="font-medium">
                      {keys ? t(keys.name) : template.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {keys ? t(keys.category) : template.category} ·{' '}
                      {keys ? t(keys.description) : template.description}
                    </span>
                  </Button>
                )
              })}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-4">
          <AutomationEditor
            value={definition}
            onChange={setDefinition}
            onSave={() => void save()}
            onPreview={() => void previewRun()}
            onRun={() => void run()}
            onCancel={() => void cancel()}
            busy={busy}
            activeRunId={activeRunId}
            dirty={dirty}
            stepStatuses={stepStatuses}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {preview && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('automations.page.preview.title')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  {t('automations.page.preview.counts', {
                    planned: preview.planned.length,
                    skipped: preview.skipped.length
                  })}
                </p>
                {preview.planned.map((item, index) => (
                  <p key={index}>
                    {item.opType}: {item.sourcePath ? `${item.sourcePath} → ` : ''}
                    {item.targetPath ?? item.reason ?? ''}
                  </p>
                ))}
                {preview.skipped.map((item, index) => (
                  <p key={index}>
                    {item.sourcePath ?? item.targetPath}: {item.reason}
                  </p>
                ))}
                {preview.warnings.map((warning, index) => (
                  <p key={index} className="text-amber-400">
                    {t('automations.page.preview.warning', { warning })}
                  </p>
                ))}
              </CardContent>
            </Card>
          )}
          {(events.length > 0 || result) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('automations.page.log.title')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {result && (
                    <>
                      <Badge>{result.status}</Badge>
                      <Badge variant="outline">
                        {t('automations.page.log.succeeded', {
                          count: result.summary.succeeded
                        })}
                      </Badge>
                      <Badge variant="outline">
                        {t('automations.page.log.failed', { count: result.summary.failed })}
                      </Badge>
                      <Badge variant="outline">
                        {t('automations.page.log.skipped', { count: result.summary.skipped })}
                      </Badge>
                    </>
                  )}
                  {activeRunId && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => void cancel()}
                    >
                      <Square /> {t('automations.page.cancel')}
                    </Button>
                  )}
                </div>
                <div className="max-h-56 space-y-1 overflow-auto rounded-md bg-muted/40 p-3 font-mono text-xs">
                  {events.map((event, index) => (
                    <p key={`${event.runId}-${index}`}>
                      [{event.event}] {event.type ?? ''} {event.status ?? ''} {event.message ?? ''}
                    </p>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogHeader>
          <DialogTitle>{t('automations.page.deleteDialog.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">
            {t('automations.page.deleteDialog.description', { name: definition.name })}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteOpen(false)}>
            {t('automations.page.deleteDialog.cancel')}
          </Button>
          <Button variant="destructive" onClick={() => void deleteAutomation()}>
            {t('automations.page.deleteDialog.confirm')}
          </Button>
        </DialogFooter>
      </Dialog>
      {notice && (
        <div
          role="status"
          className="fixed right-5 top-5 z-40 max-w-sm rounded-md border border-border bg-background p-4 shadow-lg"
        >
          <p className="font-medium">{notice.title}</p>
          <p className="text-sm text-muted-foreground">{notice.message}</p>
        </div>
      )}
      {askEvent && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) void answerAsk(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {askEvent.title ?? t('automations.askUser.defaultTitle')}
            </DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{askEvent.message}</p>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => void answerAsk(false)}>
              {askEvent.cancelText ?? t('automations.askUser.defaultCancel')}
            </Button>
            <Button onClick={() => void answerAsk(true)}>
              {askEvent.confirmText ?? t('automations.askUser.defaultConfirm')}
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  )
}
