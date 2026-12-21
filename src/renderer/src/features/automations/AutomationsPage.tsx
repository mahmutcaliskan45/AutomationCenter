import { useCallback, useEffect, useState } from 'react'
import { Eye, Play, Plus, Save, Square } from 'lucide-react'
import type {
  AutomationDefinition,
  AutomationDryRunResult,
  AutomationRunEvent,
  RunResult
} from '../../../../shared/schemas/automation'
import { Button } from '@renderer/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'

const EXAMPLE = {
  name: 'Yeni otomasyon',
  steps: [
    { id: 'scan-1', type: 'scanFolder', params: { dir: '${sourceDir}', recursive: false } },
    { id: 'copy-1', type: 'copyFile', params: { targetDir: '${targetDir}', overwrite: 'rename' } }
  ]
}
const EMPTY_VARIABLES = { sourceDir: '', targetDir: '' }

export function AutomationsPage(): React.JSX.Element {
  const [automations, setAutomations] = useState<AutomationDefinition[]>([])
  const [selectedId, setSelectedId] = useState<string | undefined>()
  const [name, setName] = useState('Yeni otomasyon')
  const [json, setJson] = useState(JSON.stringify(EXAMPLE, null, 2))
  const [variables, setVariables] = useState(JSON.stringify(EMPTY_VARIABLES, null, 2))
  const [preview, setPreview] = useState<AutomationDryRunResult | null>(null)
  const [result, setResult] = useState<RunResult | null>(null)
  const [events, setEvents] = useState<AutomationRunEvent[]>([])
  const [activeRunId, setActiveRunId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const refresh = useCallback(async () => {
    const response = await window.api.automations.list()
    if (!response.ok) {
      setError(response.error)
      return
    }
    setAutomations(response.data)
  }, [])

  useEffect(() => {
    let mounted = true
    void window.api.automations.list().then((response) => {
      if (!mounted) return
      if (!response.ok) setError(response.error)
      else setAutomations(response.data)
    })
    return () => {
      mounted = false
    }
  }, [])
  useEffect(
    () =>
      window.api.automations.onRunEvent((event) => {
        setEvents((current) => [...current.slice(-199), event])
        if (event.event === 'run:started') setActiveRunId(event.runId)
        if (event.event === 'run:finished') setActiveRunId(undefined)
      }),
    []
  )

  function loadDefinition(definition: AutomationDefinition): void {
    setSelectedId(definition.id)
    setName(definition.name)
    setJson(JSON.stringify(definition, null, 2))
    setError(undefined)
    setPreview(null)
    setResult(null)
  }

  function parseDefinition(): {
    definition: AutomationDefinition
    variables: Record<string, string>
  } {
    const value: unknown = JSON.parse(json)
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('JSON tanımı bir nesne olmalı')
    const definition = { ...(value as Record<string, unknown>), name } as AutomationDefinition
    const parsedVariables: unknown = variables.trim() ? JSON.parse(variables) : {}
    if (
      !parsedVariables ||
      typeof parsedVariables !== 'object' ||
      Array.isArray(parsedVariables) ||
      Object.values(parsedVariables).some((item) => typeof item !== 'string')
    ) {
      throw new Error('Değişkenler, string değerlerden oluşan bir JSON nesnesi olmalı')
    }
    return { definition, variables: parsedVariables as Record<string, string> }
  }

  async function save(): Promise<void> {
    setError(undefined)
    try {
      const { definition } = parseDefinition()
      const response = selectedId
        ? await window.api.automations.update(selectedId, definition)
        : await window.api.automations.create(definition)
      if (!response.ok) throw new Error(response.error)
      loadDefinition(response.data)
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Kaydetme başarısız')
    }
  }

  async function previewRun(): Promise<void> {
    setBusy(true)
    setError(undefined)
    setPreview(null)
    try {
      const input = parseDefinition()
      const response = await window.api.automations.preview(input.definition, input.variables)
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
    try {
      const input = parseDefinition()
      const response = await window.api.automations.run(input.definition, input.variables)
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

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Otomasyonlar</h1>
          <p className="text-sm text-muted-foreground">
            JSON tanımıyla ön izle, kaydet ve çalıştır.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setSelectedId(undefined)
            setName('Yeni otomasyon')
            setJson(JSON.stringify(EXAMPLE, null, 2))
            setPreview(null)
            setResult(null)
          }}
        >
          <Plus />
          Yeni (JSON)
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        <Card className="h-fit">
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
                variant={selectedId === automation.id ? 'secondary' : 'ghost'}
                className="w-full justify-start"
                onClick={() => loadDefinition(automation)}
              >
                {automation.name}
              </Button>
            ))}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">JSON tanımı</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                aria-label="Otomasyon adı"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Otomasyon adı"
              />
              <textarea
                aria-label="JSON tanımı"
                spellCheck={false}
                className="min-h-72 w-full rounded-md border border-input bg-background p-3 font-mono text-xs"
                value={json}
                onChange={(event) => setJson(event.target.value)}
                placeholder={JSON.stringify(EXAMPLE, null, 2)}
              />
              <label className="block space-y-1 text-sm">
                <span>Çalıştırma değişkenleri (JSON)</span>
                <textarea
                  aria-label="Değişkenler"
                  spellCheck={false}
                  className="min-h-20 w-full rounded-md border border-input bg-background p-3 font-mono text-xs"
                  value={variables}
                  onChange={(event) => setVariables(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void save()}>
                  <Save />
                  Kaydet
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => void previewRun()}>
                  <Eye />
                  Ön İzle (Dry-Run)
                </Button>
                <Button disabled={busy || Boolean(activeRunId)} onClick={() => void run()}>
                  <Play />
                  Çalıştır
                </Button>
                {activeRunId && (
                  <Button variant="destructive" onClick={() => void cancel()}>
                    <Square />
                    İptal
                  </Button>
                )}
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </CardContent>
          </Card>
          {preview && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Ön izleme — dosya sistemi değiştirilmedi
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <h3 className="font-medium">Planlanan ({preview.planned.length})</h3>
                  {preview.planned.length ? (
                    <ul className="list-inside list-disc">
                      {preview.planned.map((item, index) => (
                        <li key={index}>
                          {item.opType}: {item.sourcePath ? `${item.sourcePath} → ` : ''}
                          {item.targetPath ?? ''}
                          {item.reason ? ` — ${item.reason}` : ''}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">Plan yok.</p>
                  )}
                </div>
                <div>
                  <h3 className="font-medium">Atlanan ({preview.skipped.length})</h3>
                  {preview.skipped.map((item, index) => (
                    <p key={index}>
                      {item.sourcePath ?? item.targetPath}: {item.reason}
                    </p>
                  ))}
                </div>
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
              <CardContent className="space-y-3">
                {result && (
                  <p className="text-sm">
                    Durum: <b>{result.status}</b> · Süre: {result.finishedAt! - result.startedAt} ms
                    · Başarılı: {result.summary.succeeded} · Başarısız: {result.summary.failed} ·
                    Atlanan: {result.summary.skipped}
                  </p>
                )}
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
    </div>
  )
}
