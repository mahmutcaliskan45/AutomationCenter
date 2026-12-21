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
import { AutomationEditor } from './AutomationEditor'

const NEW_DEFINITION: AutomationDefinition = {
  name: 'Yeni otomasyon',
  description: '',
  variables: { sourceDir: '', targetDir: '' },
  steps: [{ id: 'scan-1', type: 'scanFolder', params: { dir: '${sourceDir}', recursive: false } }]
}

export function AutomationsPage(): React.JSX.Element {
  const [automations, setAutomations] = useState<AutomationDefinition[]>([])
  const [selectedId, setSelectedId] = useState<string>()
  const [definition, setDefinition] = useState<AutomationDefinition>(NEW_DEFINITION)
  const [baseline, setBaseline] = useState<AutomationDefinition>(NEW_DEFINITION)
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
    const copy = clone(NEW_DEFINITION)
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
    const cloned = cloneTemplateDefinition(AUTOMATION_TEMPLATES[index], crypto.randomUUID())
    cloned.id = undefined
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
      setError(caught instanceof Error ? caught.message : 'Kaydetme başarısız')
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
      setError(caught instanceof Error ? caught.message : 'Ön izleme başarısız')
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
      setError(caught instanceof Error ? caught.message : 'Çalıştırma başarısız')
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
          <h1 className="text-2xl font-semibold">Otomasyonlar</h1>
          <p className="text-sm text-muted-foreground">Görsel adım editörü ve hazır şablonlar</p>
        </div>
        <Button variant="outline" onClick={createNew}>
          <Plus /> Yeni
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[250px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Kayıtlı otomasyonlar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {automations.length === 0 && (
                <p className="text-sm text-muted-foreground">Henüz kayıt yok.</p>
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
                  {selectedId === automation.id && <Badge variant="outline">Seçili</Badge>}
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
              <Trash2 /> Otomasyonu sil
            </Button>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Hazır şablonlar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {AUTOMATION_TEMPLATES.map((template, index) => (
                <Button
                  key={template.key}
                  type="button"
                  variant="ghost"
                  className="h-auto w-full flex-col items-start py-2 text-left"
                  onClick={() => fromTemplate(index)}
                >
                  <span className="font-medium">{template.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {template.category} · {template.description}
                  </span>
                </Button>
              ))}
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
                  Ön izleme — dosya sistemi değiştirilmedi
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  Planlanan: {preview.planned.length} · Atlanan: {preview.skipped.length}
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
                    Uyarı: {warning}
                  </p>
                ))}
              </CardContent>
            </Card>
          )}
          {(events.length > 0 || result) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Çalıştırma günlüğü</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {result && (
                    <>
                      <Badge>{result.status}</Badge>
                      <Badge variant="outline">Başarılı {result.summary.succeeded}</Badge>
                      <Badge variant="outline">Başarısız {result.summary.failed}</Badge>
                      <Badge variant="outline">Atlanan {result.summary.skipped}</Badge>
                    </>
                  )}
                  {activeRunId && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => void cancel()}
                    >
                      <Square /> İptal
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
          <DialogTitle>Otomasyonu sil?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">
            {definition.name} kaydı kalıcı olarak silinecek.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteOpen(false)}>
            Vazgeç
          </Button>
          <Button variant="destructive" onClick={() => void deleteAutomation()}>
            Sil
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
            <DialogTitle>{askEvent.title ?? 'Onay gerekiyor'}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{askEvent.message}</p>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => void answerAsk(false)}>
              {askEvent.cancelText ?? 'İptal'}
            </Button>
            <Button onClick={() => void answerAsk(true)}>{askEvent.confirmText ?? 'Onayla'}</Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  )
}
