import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RotateCcw,
  Trash2
} from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import type {
  AutomationDefinition,
  AutomationRunEvent
} from '../../../../shared/schemas/automation'
import type {
  HistoryOperationRow,
  HistoryRunRow,
  HistoryStepRow,
  HistoryTrashItem
} from '../../../../shared/schemas/history'
import type { HistoryRunDetail } from '../../../../shared/types/api'
import { useTranslation, type TranslateFn } from '@renderer/hooks/useTranslation'

const PAGE_SIZES = [25, 50] as const
type Tab = 'runs' | 'operations' | 'trash'

function formatDate(timestamp: number | null): string {
  return timestamp === null
    ? '—'
    : new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short' }).format(timestamp)
}
function formatDuration(startedAt: number | null, finishedAt: number | null): string {
  if (startedAt === null) return '—'
  const duration = Math.max(0, (finishedAt ?? Date.now()) - startedAt)
  if (duration < 1000) return `${duration} ms`
  if (duration < 60_000) return `${(duration / 1000).toFixed(1)} sn`
  return `${Math.floor(duration / 60_000)} dk ${Math.floor((duration % 60_000) / 1000)} sn`
}
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}
function startOfDay(value: string): number | undefined {
  if (!value) return undefined
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? undefined : date.getTime()
}
function endOfDay(value: string): number | undefined {
  if (!value) return undefined
  const date = new Date(`${value}T23:59:59.999`)
  return Number.isNaN(date.getTime()) ? undefined : date.getTime()
}
function parseJson(value: string | null): unknown {
  if (!value) return null
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}
function statusClass(status: string): string {
  if (status === 'success' || status === 'undone') return 'bg-emerald-500/15 text-emerald-400'
  if (status === 'failed') return 'bg-destructive/15 text-destructive'
  if (status === 'running') return 'bg-amber-500/15 text-amber-400'
  if (status === 'cancelled' || status === 'skipped') return 'bg-muted text-muted-foreground'
  return 'bg-primary/15 text-primary'
}
function StatusBadge({ status }: { status: string }): React.JSX.Element {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(status)}`}
    >
      {status}
    </span>
  )
}
function pageFilters(from: string, to: string): { fromTimestamp?: number; toTimestamp?: number } {
  const lower = startOfDay(from)
  const upper = endOfDay(to)
  return {
    ...(lower === undefined ? {} : { fromTimestamp: lower }),
    ...(upper === undefined ? {} : { toTimestamp: upper })
  }
}
function undoPreview(operation: HistoryOperationRow, t: TranslateFn): string {
  const source = operation.sourcePath ?? '—'
  const target = operation.targetPath ?? '—'
  if (operation.opType === 'move' || operation.opType === 'rename') {
    return t('history.undo.preview.move', { target, source })
  }
  if (operation.opType === 'copy') {
    return t('history.undo.preview.copy', { target })
  }
  if (operation.opType === 'delete') {
    return t('history.undo.preview.delete', { target, source })
  }
  return t('history.undo.preview.other', { target })
}
function parseOverrides(raw: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const line of raw.split(/\r?\n/)) {
    const separator = line.indexOf('=')
    if (separator <= 0) continue
    values[line.slice(0, separator).trim()] = line.slice(separator + 1)
  }
  return values
}

export function HistoryPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>('runs')
  const [runs, setRuns] = useState<HistoryRunRow[]>([])
  const [operations, setOperations] = useState<HistoryOperationRow[]>([])
  const [trashItems, setTrashItems] = useState<HistoryTrashItem[]>([])
  const [automations, setAutomations] = useState<AutomationDefinition[]>([])
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(25)
  const [total, setTotal] = useState(0)
  const [status, setStatus] = useState('')
  const [automationId, setAutomationId] = useState('')
  const [opType, setOpType] = useState('')
  const [operationStatus, setOperationStatus] = useState('')
  const [refreshIndex, setRefreshIndex] = useState(0)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [retentionDays, setRetentionDays] = useState(14)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [detail, setDetail] = useState<HistoryRunDetail | null>(null)
  const [askEvent, setAskEvent] = useState<AutomationRunEvent | null>(null)
  const [rerunTarget, setRerunTarget] = useState<HistoryRunRow | null>(null)
  const [overrideText, setOverrideText] = useState('')
  const [selectedTrash, setSelectedTrash] = useState<string[]>([])
  const [purgeDialogOpen, setPurgeDialogOpen] = useState(false)

  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const filters = useMemo(() => pageFilters(from, to), [from, to])

  const loadTrash = useCallback(async () => {
    const result = await window.api.trash.list()
    if (result.ok) {
      setTrashItems(result.data)
      setSelectedTrash((current) =>
        current.filter((name) => result.data.some((item) => item.fileName === name))
      )
    } else {
      setError(result.error)
    }
  }, [])

  const loadDetail = useCallback(async (runId: string) => {
    const result = await window.api.history.getRun(runId)
    if (result.ok) setDetail(result.data)
    else setError(result.error)
  }, [])

  useEffect(() => {
    let mounted = true
    void window.api.automations.list().then((result) => {
      if (mounted && result.ok) setAutomations(result.data)
    })
    void window.api.settings.get<number>('trashRetentionDays').then((value) => {
      if (mounted && typeof value === 'number' && value >= 1 && value <= 365)
        setRetentionDays(value)
    })
    const unsubscribe = window.api.automations.onRunEvent((event) => {
      if (event.event === 'ask') setAskEvent(event)
      if (event.event === 'run:finished') setAskEvent(null)
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (tab === 'runs') {
      void window.api.history
        .listRuns({
          ...filters,
          limit: pageSize,
          offset: page * pageSize,
          ...(status
            ? { status: status as 'pending' | 'running' | 'success' | 'failed' | 'cancelled' }
            : {}),
          ...(automationId ? { automationId } : {})
        })
        .then((result) => {
          if (result.ok) {
            setRuns(result.data.runs)
            setTotal(result.data.total)
          } else setError(result.error)
          setBusy(false)
        })
    } else if (tab === 'operations') {
      void window.api.history
        .listOperations({
          ...filters,
          limit: pageSize,
          offset: page * pageSize,
          ...(opType ? { opType } : {}),
          ...(operationStatus
            ? {
                status: operationStatus as 'planned' | 'running' | 'success' | 'failed' | 'skipped'
              }
            : {})
        })
        .then((result) => {
          if (result.ok) {
            setOperations(result.data.operations)
            setTotal(result.data.total)
          } else setError(result.error)
          setBusy(false)
        })
    } else {
      void Promise.resolve()
        .then(loadTrash)
        .finally(() => setBusy(false))
    }
  }, [
    tab,
    page,
    pageSize,
    status,
    automationId,
    opType,
    operationStatus,
    filters,
    loadTrash,
    refreshIndex
  ])

  async function undoOne(operation: HistoryOperationRow): Promise<void> {
    const preview = undoPreview(operation, t)
    if (!window.confirm(t('history.undo.confirmOne', { preview }))) return
    setBusy(true)
    setError('')
    const result = await window.api.history.undoOperation(operation.id)
    if (!result.ok) setError(result.error)
    else {
      setNotice(t('history.undo.done'))
      if (detail) await loadDetail(detail.run.id)
    }
    if (tab === 'operations') {
      const refreshed = await window.api.history.listOperations({
        ...filters,
        limit: pageSize,
        offset: page * pageSize,
        ...(opType ? { opType } : {}),
        ...(operationStatus
          ? { status: operationStatus as 'planned' | 'running' | 'success' | 'failed' | 'skipped' }
          : {})
      })
      if (refreshed.ok) {
        setOperations(refreshed.data.operations)
        setTotal(refreshed.data.total)
      }
    }
    setBusy(false)
  }

  async function undoAll(runId: string): Promise<void> {
    const candidates = [...(detail?.operations ?? [])]
      .reverse()
      .filter((operation) => operation.undoStatus === 'available')
    if (!candidates.length) return
    setBusy(true)
    let undone = 0
    let failed = 0
    for (const operation of candidates) {
      const preview = undoPreview(operation, t)
      if (!window.confirm(t('history.undo.confirmAll', { preview }))) continue
      const result = await window.api.history.undoOperation(operation.id)
      if (result.ok) undone += 1
      else {
        failed += 1
        setError(`${operation.opType}: ${result.error}`)
      }
    }
    setNotice(
      failed
        ? t('history.undo.allDoneWithFailures', { undone, failed })
        : t('history.undo.allDone', { undone })
    )
    await loadDetail(runId)
    setBusy(false)
  }

  async function answerRerunAsk(confirmed: boolean): Promise<void> {
    const requestId = askEvent?.requestId
    if (!requestId) return
    const result = await window.api.automations.answerAsk(requestId, confirmed)
    if (!result.ok) setError(result.error)
    setAskEvent(null)
  }

  async function confirmRerun(): Promise<void> {
    if (!rerunTarget) return
    setBusy(true)
    const result = await window.api.history.rerun(rerunTarget.id, parseOverrides(overrideText))
    setBusy(false)
    setRerunTarget(null)
    setOverrideText('')
    if (!result.ok) setError(result.error)
    else {
      setNotice(t('history.rerun.started', { runId: result.data.runId }))
      setTab('runs')
      setPage(0)
      setRefreshIndex((current) => current + 1)
    }
  }

  async function restoreSelected(): Promise<void> {
    if (!selectedTrash.length) return
    setBusy(true)
    const outcomes: string[] = []
    for (const fileName of selectedTrash) {
      const result = await window.api.trash.restore(fileName)
      outcomes.push(
        result.ok ? t('trash.outcome.restored', { name: fileName }) : `${fileName}: ${result.error}`
      )
    }
    setNotice(outcomes.join(' · '))
    setSelectedTrash([])
    await loadTrash()
    setBusy(false)
  }

  async function purgeSelected(): Promise<void> {
    setBusy(true)
    const outcomes: string[] = []
    for (const fileName of selectedTrash) {
      const result = await window.api.trash.purge(fileName)
      outcomes.push(
        result.ok ? t('trash.outcome.purged', { name: fileName }) : `${fileName}: ${result.error}`
      )
    }
    setPurgeDialogOpen(false)
    setNotice(outcomes.join(' · '))
    setSelectedTrash([])
    await loadTrash()
    setBusy(false)
  }

  async function purgeExpired(): Promise<void> {
    if (!window.confirm(t('trash.expired.confirm', { days: retentionDays }))) return
    setBusy(true)
    const result = await window.api.trash.purgeExpired()
    if (result.ok) setNotice(t('trash.expired.done', { count: result.data.removed }))
    else setError(result.error)
    await loadTrash()
    setBusy(false)
  }

  function selectAllTrash(checked: boolean): void {
    setSelectedTrash(checked ? trashItems.map((item) => item.fileName) : [])
  }
  function toggleTrashItem(fileName: string): void {
    setSelectedTrash((current) =>
      current.includes(fileName)
        ? current.filter((name) => name !== fileName)
        : [...current, fileName]
    )
  }

  const tabButtonClass = (selected: boolean): string =>
    `rounded-md px-3 py-2 text-sm font-medium ${selected ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('history.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('history.subtitle')}</p>
      </div>

      <div
        className="flex flex-wrap gap-2 border-b border-border pb-3"
        role="tablist"
        aria-label={t('history.tabs.aria')}
      >
        <button
          type="button"
          className={tabButtonClass(tab === 'runs')}
          onClick={() => {
            setTab('runs')
            setPage(0)
          }}
        >
          {t('history.tabs.runs')}
        </button>
        <button
          type="button"
          className={tabButtonClass(tab === 'operations')}
          onClick={() => {
            setTab('operations')
            setPage(0)
          }}
        >
          {t('history.tabs.operations')}
        </button>
        <button
          type="button"
          className={tabButtonClass(tab === 'trash')}
          onClick={() => {
            setTab('trash')
            setPage(0)
          }}
        >
          {t('history.tabs.trash')}
        </button>
      </div>

      {tab !== 'trash' && (
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 pt-5">
            <label className="space-y-1 text-xs text-muted-foreground">
              {t('history.filters.from')}
              <input
                aria-label={t('history.filters.from')}
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setPage(0)
                }}
                className="block h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              {t('history.filters.to')}
              <input
                aria-label={t('history.filters.to')}
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value)
                  setPage(0)
                }}
                className="block h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
              />
            </label>
            {tab === 'runs' && (
              <>
                <label className="space-y-1 text-xs text-muted-foreground">
                  {t('history.filters.status')}
                  <select
                    aria-label={t('history.filters.statusAria')}
                    value={status}
                    onChange={(event) => {
                      setStatus(event.target.value)
                      setPage(0)
                    }}
                    className="block h-9 min-w-36 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                  >
                    <option value="">{t('history.filters.allStatuses')}</option>
                    <option value="success">{t('history.status.success')}</option>
                    <option value="failed">{t('history.status.failed')}</option>
                    <option value="cancelled">{t('history.status.cancelled')}</option>
                    <option value="running">{t('history.status.running')}</option>
                    <option value="pending">{t('history.status.pending')}</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  {t('history.filters.automation')}
                  <select
                    aria-label={t('history.filters.automationAria')}
                    value={automationId}
                    onChange={(event) => {
                      setAutomationId(event.target.value)
                      setPage(0)
                    }}
                    className="block h-9 min-w-48 max-w-64 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                  >
                    <option value="">{t('history.filters.allAutomations')}</option>
                    {automations.map((automation) => (
                      <option key={automation.id} value={automation.id}>
                        {automation.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {tab === 'operations' && (
              <>
                <label className="space-y-1 text-xs text-muted-foreground">
                  {t('history.filters.opType')}
                  <input
                    aria-label={t('history.filters.opTypeAria')}
                    value={opType}
                    onChange={(event) => {
                      setOpType(event.target.value)
                      setPage(0)
                    }}
                    placeholder={t('history.filters.opTypePlaceholder')}
                    className="block h-9 w-48 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  {t('history.filters.status')}
                  <select
                    aria-label={t('history.filters.opStatusAria')}
                    value={operationStatus}
                    onChange={(event) => {
                      setOperationStatus(event.target.value)
                      setPage(0)
                    }}
                    className="block h-9 min-w-36 rounded-md border border-input bg-background px-2 text-sm text-foreground"
                  >
                    <option value="">{t('history.filters.allStatuses')}</option>
                    <option value="success">{t('history.status.success')}</option>
                    <option value="failed">{t('history.status.failed')}</option>
                    <option value="running">{t('history.status.running')}</option>
                    <option value="planned">{t('history.status.planned')}</option>
                    <option value="skipped">{t('history.status.skipped')}</option>
                  </select>
                </label>
              </>
            )}
            <label className="space-y-1 text-xs text-muted-foreground">
              {t('history.filters.pageSize')}
              <select
                aria-label={t('history.filters.pageSize')}
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value) as (typeof PAGE_SIZES)[number])
                  setPage(0)
                }}
                className="block h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </CardContent>
        </Card>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
          <button type="button" className="ml-auto underline" onClick={() => setError('')}>
            {t('common.close')}
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
        >
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          {notice}
          <button type="button" className="ml-auto underline" onClick={() => setNotice('')}>
            {t('common.close')}
          </button>
        </div>
      )}

      {tab === 'runs' && (
        <Card>
          <CardHeader>
            <CardTitle>
              {t('history.runs.title')}{' '}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {t('history.runs.count', { total })}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {busy ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t('history.runs.loading')}
              </p>
            ) : runs.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t('history.runs.empty')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="pb-2">{t('history.table.time')}</th>
                      <th className="pb-2">{t('history.table.automation')}</th>
                      <th className="pb-2">{t('history.table.status')}</th>
                      <th className="pb-2">{t('history.table.duration')}</th>
                      <th className="pb-2">{t('history.table.steps')}</th>
                      <th className="pb-2 text-right">{t('history.table.action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {runs.map((run) => {
                      const summary = parseJson(run.summaryJson) as { total?: number } | null
                      return (
                        <tr key={run.id}>
                          <td className="py-3 pr-3 whitespace-nowrap">
                            {formatDate(run.startedAt)}
                          </td>
                          <td className="py-3 pr-3">{run.automationName}</td>
                          <td className="py-3 pr-3">
                            <StatusBadge status={run.status} />
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">
                            {formatDuration(run.startedAt, run.finishedAt)}
                          </td>
                          <td className="py-3 pr-3">{summary?.total ?? '—'}</td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void loadDetail(run.id)}
                            >
                              {t('history.run.detail')}
                            </Button>
                            {run.automationId && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="ml-1"
                                onClick={() => setRerunTarget(run)}
                              >
                                {t('history.run.rerun')}
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {total > 0 && <Pagination page={page} pageCount={pageCount} setPage={setPage} />}
          </CardContent>
        </Card>
      )}

      {tab === 'operations' && (
        <Card>
          <CardHeader>
            <CardTitle>
              {t('history.ops.title')}{' '}
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {t('history.ops.count', { total })}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {busy ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t('history.ops.loading')}
              </p>
            ) : operations.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {t('history.ops.empty')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="pb-2">{t('history.table.time')}</th>
                      <th className="pb-2">{t('history.table.type')}</th>
                      <th className="pb-2">{t('history.table.sourceTarget')}</th>
                      <th className="pb-2">{t('history.table.status')}</th>
                      <th className="pb-2">{t('history.table.undo')}</th>
                      <th className="pb-2 text-right">{t('history.table.action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {operations.map((operation) => (
                      <tr key={operation.id}>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {formatDate(operation.createdAt)}
                        </td>
                        <td className="py-3 pr-3">{operation.opType}</td>
                        <td className="max-w-[360px] py-3 pr-3">
                          <span
                            className="block truncate"
                            title={`${operation.sourcePath ?? '—'} → ${operation.targetPath ?? '—'}`}
                          >
                            {operation.sourcePath ?? '—'} → {operation.targetPath ?? '—'}
                          </span>
                        </td>
                        <td className="py-3 pr-3">
                          <StatusBadge status={operation.status} />
                        </td>
                        <td className="py-3 pr-3">
                          {operation.undoStatus === 'undone' ? (
                            <StatusBadge status="undone" />
                          ) : operation.undoStatus === 'failed' ? (
                            <span title={t('history.ops.undoFailedTitle')}>
                              <StatusBadge status="failed" />
                            </span>
                          ) : operation.undoStatus === 'available' ? (
                            <StatusBadge status="available" />
                          ) : (
                            <span className="text-muted-foreground">
                              {t('history.ops.undoNone')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {operation.undoStatus === 'available' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void undoOne(operation)}
                            >
                              <RotateCcw className="mr-1 h-3.5 w-3.5" />
                              {t('history.ops.undo')}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {total > 0 && <Pagination page={page} pageCount={pageCount} setPage={setPage} />}
          </CardContent>
        </Card>
      )}

      {tab === 'trash' && (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>{t('trash.title')}</CardTitle>
              <p className="mt-2 text-sm text-muted-foreground">
                {t('trash.retentionInfo', { days: retentionDays })}
              </p>
            </div>
            <Button variant="outline" onClick={() => void purgeExpired()} disabled={busy}>
              <Clock3 className="mr-1 h-4 w-4" />
              {t('trash.expired.action')}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {trashItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedTrash.length === trashItems.length && trashItems.length > 0}
                    onChange={(event) => selectAllTrash(event.target.checked)}
                  />
                  {t('trash.selectAll')}
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!selectedTrash.length || busy}
                  onClick={() => void restoreSelected()}
                >
                  <RotateCcw className="mr-1 h-4 w-4" />
                  {t('trash.restoreSelected', { count: selectedTrash.length })}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={!selectedTrash.length || busy}
                  onClick={() => setPurgeDialogOpen(true)}
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  {t('trash.purge.action')}
                </Button>
              </div>
            )}
            {busy ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t('trash.loading')}</p>
            ) : trashItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t('trash.empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="w-10 pb-2" />
                      <th className="pb-2">{t('trash.table.item')}</th>
                      <th className="pb-2">{t('trash.table.originalPath')}</th>
                      <th className="pb-2">{t('trash.table.size')}</th>
                      <th className="pb-2">{t('trash.table.trashedAt')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trashItems.map((item) => (
                      <tr key={item.fileName}>
                        <td className="py-3">
                          <input
                            aria-label={t('trash.item.selectAria', { name: item.fileName })}
                            type="checkbox"
                            checked={selectedTrash.includes(item.fileName)}
                            onChange={() => toggleTrashItem(item.fileName)}
                          />
                        </td>
                        <td className="py-3 pr-3 font-medium">
                          {item.fileName.slice(item.fileName.indexOf('__') + 2)}
                        </td>
                        <td className="max-w-[380px] py-3 pr-3">
                          <span
                            className="block truncate"
                            title={item.originalPath || t('trash.metaMissing')}
                          >
                            {item.originalPath || t('trash.metaMissing')}
                          </span>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">{formatSize(item.size)}</td>
                        <td className="py-3 whitespace-nowrap">{formatDate(item.trashedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) setDetail(null)
        }}
        className="max-w-4xl"
      >
        {detail && (
          <>
            <DialogHeader onClose={() => setDetail(null)}>
              <DialogTitle>{detail.run.automationName}</DialogTitle>
              <DialogDescription>
                {t('history.detail.description', {
                  id: detail.run.id,
                  date: formatDate(detail.run.startedAt),
                  duration: formatDuration(detail.run.startedAt, detail.run.finishedAt)
                })}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-6">
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t('history.detail.status')}</h3>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge status={detail.run.status} />
                  {detail.run.error && (
                    <span className="text-sm text-destructive">{detail.run.error}</span>
                  )}
                </div>
              </section>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">{t('history.detail.variables')}</h3>
                <pre className="max-h-40 overflow-auto rounded-md bg-muted p-3 text-xs">
                  {JSON.stringify(parseJson(detail.run.variablesJson) ?? {}, null, 2)}
                </pre>
              </section>
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    {t('history.detail.stepsTitle', { count: detail.steps.length })}
                  </h3>
                  {detail.operations.some((operation) => operation.undoStatus === 'available') && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void undoAll(detail.run.id)}
                    >
                      <RotateCcw className="mr-1 h-4 w-4" />
                      {t('history.ops.undoAll')}
                    </Button>
                  )}
                </div>
                {detail.steps.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('history.detail.noSteps')}</p>
                ) : (
                  <div className="space-y-2">
                    {detail.steps.map((step) => (
                      <StepDetails key={step.id} step={step} />
                    ))}
                  </div>
                )}
              </section>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">
                  {t('history.detail.relatedOps', { count: detail.operations.length })}
                </h3>
                {detail.operations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t('history.detail.noRelatedOps')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.operations.map((operation) => (
                      <div
                        key={operation.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <strong>{operation.opType}</strong>
                            <StatusBadge status={operation.status} />
                            {operation.undoStatus && <StatusBadge status={operation.undoStatus} />}
                          </div>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {operation.sourcePath ?? '—'} → {operation.targetPath ?? '—'}
                          </p>
                          {operation.message && (
                            <p className="mt-1 text-xs text-destructive">{operation.message}</p>
                          )}
                        </div>
                        {operation.undoStatus === 'available' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void undoOne(operation)}
                          >
                            <RotateCcw className="mr-1 h-4 w-4" />
                            {t('history.ops.undo')}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDetail(null)}>
                {t('common.close')}
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      <Dialog
        open={rerunTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRerunTarget(null)
        }}
      >
        {rerunTarget && (
          <>
            <DialogHeader onClose={() => setRerunTarget(null)}>
              <DialogTitle>{t('history.rerun.title')}</DialogTitle>
              <DialogDescription>
                {t('history.rerun.description', { name: rerunTarget.automationName })}
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <label className="space-y-2 text-sm">
                {t('history.rerun.overridesLabel')}
                <textarea
                  value={overrideText}
                  onChange={(event) => setOverrideText(event.target.value)}
                  rows={6}
                  placeholder={t('history.rerun.overridesPlaceholder')}
                  className="block w-full rounded-md border border-input bg-background p-3 font-mono text-xs"
                />
              </label>
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRerunTarget(null)}>
                {t('history.rerun.cancel')}
              </Button>
              <Button disabled={busy} onClick={() => void confirmRerun()}>
                {busy ? t('history.rerun.starting') : t('history.rerun.confirm')}
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      <Dialog
        open={askEvent !== null}
        onOpenChange={(open) => {
          if (!open) void answerRerunAsk(false)
        }}
      >
        {askEvent && (
          <>
            <DialogHeader>
              <DialogTitle>{askEvent.title ?? t('history.ask.title')}</DialogTitle>
              <DialogDescription>{askEvent.message ?? t('history.ask.message')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => void answerRerunAsk(false)}>
                {askEvent.cancelText ?? t('common.cancel')}
              </Button>
              <Button onClick={() => void answerRerunAsk(true)}>
                {askEvent.confirmText ?? t('history.ask.confirm')}
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      <Dialog open={purgeDialogOpen} onOpenChange={setPurgeDialogOpen}>
        <DialogHeader onClose={() => setPurgeDialogOpen(false)}>
          <DialogTitle>{t('trash.confirm.purgeTitle')}</DialogTitle>
          <DialogDescription>
            {t('trash.confirm.purgeDescription', { count: selectedTrash.length })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">{t('trash.confirm.purgeNote')}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPurgeDialogOpen(false)}>
            {t('trash.confirm.cancel')}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => void purgeSelected()}>
            {t('trash.purge.action')}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  )
}

function Pagination({
  page,
  pageCount,
  setPage
}: {
  page: number
  pageCount: number
  setPage: (page: number) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="flex items-center justify-end gap-3 border-t border-border pt-3 text-sm text-muted-foreground">
      <span>{t('history.pagination.page', { page: page + 1, pageCount })}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('history.pagination.prev')}
        disabled={page <= 0}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('history.pagination.next')}
        disabled={page + 1 >= pageCount}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  )
}

function StepDetails({ step }: { step: HistoryStepRow }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-8 text-xs text-muted-foreground">#{step.stepIndex + 1}</span>
        <strong className="text-sm">{step.stepType}</strong>
        <StatusBadge status={step.status} />
        <span className="ml-auto text-xs text-muted-foreground">
          {formatDuration(step.startedAt, step.finishedAt)}
        </span>
      </div>
      {step.message && (
        <p
          className={`mt-2 text-sm ${step.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {step.message}
        </p>
      )}
      {step.detailsJson && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            {t('history.step.details')}
          </summary>
          <pre className="mt-2 max-h-40 overflow-auto rounded bg-muted p-2">
            {JSON.stringify(parseJson(step.detailsJson), null, 2)}
          </pre>
        </details>
      )}
    </div>
  )
}
