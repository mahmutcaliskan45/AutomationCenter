import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  CircleAlert,
  FolderKanban,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  Workflow,
  type LucideIcon
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
import { Badge, type BadgeProps } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { Toast, type ToastKind } from '@renderer/components/ui/toast'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { cn } from '@renderer/lib/utils'
import type { I18nKey } from '../../../../shared/i18n'
import type {
  AutomationDefinition,
  AutomationRunEvent
} from '../../../../shared/schemas/automation'
import type { WorkProfile } from '../../../../shared/schemas/workProfiles'
import type {
  DashboardOverview,
  FrequentProfile,
  TopAutomation
} from '../../../../shared/types/api'

const REFRESH_INTERVAL_MS = 30_000
const TOAST_DURATION_MS = 6_000

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short' }).format(
    timestamp
  )
}

function formatClock(timestamp: number): string {
  return new Intl.DateTimeFormat('tr-TR', { timeStyle: 'medium' }).format(timestamp)
}

function formatDuration(durationMs: number | null): string {
  if (durationMs === null) return '—'
  const duration = Math.max(0, durationMs)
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

function formatPercent(rate: number): string {
  return `%${Math.round(rate * 100)}`
}

const STATUS_LABEL_KEYS: Record<string, I18nKey> = {
  success: 'dashboard.status.success',
  failed: 'dashboard.status.failed',
  running: 'dashboard.status.running',
  cancelled: 'dashboard.status.cancelled',
  pending: 'dashboard.status.pending'
}

function statusVariant(status: string): BadgeProps['variant'] {
  if (status === 'success') return 'success'
  if (status === 'failed') return 'destructive'
  if (status === 'running') return 'warning'
  return 'secondary'
}

function StatusBadge({ status }: { status: string }): React.JSX.Element {
  const { t } = useTranslation()
  const labelKey = STATUS_LABEL_KEYS[status]
  return (
    <Badge variant={statusVariant(status)} data-testid="status-badge" data-status={status}>
      {labelKey ? t(labelKey) : status}
    </Badge>
  )
}

interface StatCardProps {
  testId: string
  icon: LucideIcon
  label: string
  value: ReactNode
  sub?: ReactNode
  children?: ReactNode
}

function StatCard({
  testId,
  icon: Icon,
  label,
  value,
  sub,
  children
}: StatCardProps): React.JSX.Element {
  return (
    <Card data-testid={testId}>
      <CardContent className="flex h-full flex-col gap-1.5 p-4">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </div>
        <div className="text-2xl font-semibold tracking-tight" data-testid={`${testId}-value`}>
          {value}
        </div>
        {sub !== undefined && <div className="text-xs text-muted-foreground">{sub}</div>}
        {children}
      </CardContent>
    </Card>
  )
}

interface EmptyStateProps {
  testId: string
  title: string
  description?: string
  to: string
  actionLabel: string
}

function EmptyState({
  testId,
  title,
  description,
  to,
  actionLabel
}: EmptyStateProps): React.JSX.Element {
  return (
    <div
      className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-4 py-8 text-center"
      data-testid={testId}
    >
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-xs text-xs text-muted-foreground">{description}</p>}
      <Button asChild size="sm" variant="outline" className="mt-2">
        <Link to={to}>{actionLabel}</Link>
      </Button>
    </div>
  )
}

export function DashboardPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [automationDefs, setAutomationDefs] = useState<Map<string, AutomationDefinition>>(new Map())
  const [profileDefs, setProfileDefs] = useState<Map<string, WorkProfile>>(new Map())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ kind: ToastKind; message: string } | null>(null)
  const [confirmAutomation, setConfirmAutomation] = useState<TopAutomation | null>(null)
  const [runningAutomationId, setRunningAutomationId] = useState<string | null>(null)
  const [launchingProfileId, setLaunchingProfileId] = useState<string | null>(null)
  const [askEvent, setAskEvent] = useState<AutomationRunEvent | null>(null)

  const requestSeq = useRef(0)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((kind: ToastKind, message: string): void => {
    setToast({ kind, message })
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => {
      setToast(null)
      toastTimer.current = null
    }, TOAST_DURATION_MS)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    []
  )

  const load = useCallback(
    async (mode: 'initial' | 'manual' | 'silent' = 'silent'): Promise<void> => {
      const seq = ++requestSeq.current
      if (mode === 'manual') setRefreshing(true)
      try {
        const [overviewResult, automationsResult, profilesResult] = await Promise.all([
          window.api.dashboard.getOverview(),
          window.api.automations.list(),
          window.api.profiles.list()
        ])
        if (seq !== requestSeq.current) return
        if (!overviewResult.ok) {
          setError(overviewResult.error)
          return
        }
        setOverview(overviewResult.data)
        setError(null)
        if (automationsResult.ok) {
          setAutomationDefs(
            new Map(
              automationsResult.data
                .filter((item): item is AutomationDefinition & { id: string } => Boolean(item.id))
                .map((item) => [item.id, item])
            )
          )
        }
        if (profilesResult.ok) {
          setProfileDefs(new Map(profilesResult.data.map((profile) => [profile.id, profile])))
        }
      } catch (caught) {
        if (seq !== requestSeq.current) return
        setError(caught instanceof Error ? caught.message : t('dashboard.error.title'))
      } finally {
        if (seq === requestSeq.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [t]
  )

  // Açılışta yükle + 30 sn interval + sekme geri geldiğinde (visibilitychange) yenile.
  useEffect(() => {
    // İlk yükleme mikro görevde başlatılır; effect gövdesinde senkron setState olmaz.
    void Promise.resolve().then(() => load('initial'))
    const timer = window.setInterval(() => {
      if (!document.hidden) void load('silent')
    }, REFRESH_INTERVAL_MS)
    const onVisibilityChange = (): void => {
      if (!document.hidden) void load('silent')
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      requestSeq.current += 1
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [load])

  // Dashboard'dan başlatılan bir çalıştırma askUser adımında onay isterse yakala.
  useEffect(() => {
    const unsubscribe = window.api.automations.onRunEvent((event) => {
      if (event.event === 'ask') setAskEvent(event)
      if (event.event === 'run:finished') setAskEvent(null)
    })
    return unsubscribe
  }, [])

  async function answerAsk(confirmed: boolean): Promise<void> {
    const requestId = askEvent?.requestId
    setAskEvent(null)
    if (!requestId) return
    const result = await window.api.automations.answerAsk(requestId, confirmed)
    if (!result.ok) showToast('error', result.error)
  }

  async function runAutomation(target: TopAutomation): Promise<void> {
    setConfirmAutomation(null)
    if (!automationDefs.has(target.automationId)) {
      showToast('error', t('dashboard.toast.itemMissing', { name: target.name }))
      await load('silent')
      return
    }
    setRunningAutomationId(target.automationId)
    try {
      // Mevcut automation:run kanalı; motor tanımı kimlik üzerinden çözer ve kaydı kendisi açar.
      const response = await window.api.automations.run(target.automationId)
      if (!response.ok) {
        showToast(
          'error',
          t('dashboard.toast.automationFailedWith', { name: target.name, error: response.error })
        )
        return
      }
      const result = response.data
      if (result.status === 'success') {
        showToast('success', t('dashboard.toast.automationSucceeded', { name: target.name }))
      } else if (result.status === 'cancelled') {
        showToast('info', t('dashboard.toast.automationCancelled', { name: target.name }))
      } else {
        const failedStep = result.steps.find((step) => step.status === 'failed' && step.message)
        showToast(
          'error',
          t('dashboard.toast.automationFailedDetail', {
            name: target.name,
            detail: failedStep?.message ? `: ${failedStep.message}` : '.'
          })
        )
      }
    } catch (caught) {
      showToast(
        'error',
        caught instanceof Error
          ? caught.message
          : t('dashboard.toast.automationFailedGeneric', { name: target.name })
      )
    } finally {
      setAskEvent(null)
      setRunningAutomationId(null)
      await load('silent')
    }
  }

  async function launchProfile(target: FrequentProfile): Promise<void> {
    const profile = profileDefs.get(target.profileId)
    if (!profile) {
      showToast('error', t('dashboard.toast.itemMissing', { name: target.name }))
      await load('silent')
      return
    }
    setLaunchingProfileId(target.profileId)
    try {
      const response = await window.api.profiles.run(profile)
      if (!response.ok) {
        showToast(
          'error',
          t('dashboard.toast.profileFailedWith', { name: profile.name, error: response.error })
        )
        return
      }
      const result = response.data
      if (result.ok) {
        showToast(
          'success',
          t('dashboard.toast.profileStarted', { name: profile.name, count: result.started })
        )
      } else if (result.missingApps.length > 0 && result.failed === 0) {
        const names = result.missingApps.map((app) => app.name).join(', ')
        showToast(
          'error',
          t(
            result.missingApps.length === 1
              ? 'dashboard.toast.appMissingOne'
              : 'dashboard.toast.appsMissingMany',
            { names }
          )
        )
      } else {
        const failedDetail = result.details.find(
          (detail) => detail.status === 'failed' && detail.message
        )
        showToast(
          'error',
          t('dashboard.toast.profileFailedDetail', {
            name: profile.name,
            detail: failedDetail ? `: ${failedDetail.message}` : '.'
          })
        )
      }
    } catch (caught) {
      showToast(
        'error',
        caught instanceof Error
          ? caught.message
          : t('dashboard.toast.profileFailedGeneric', { name: profile.name })
      )
    } finally {
      setLaunchingProfileId(null)
      await load('silent')
    }
  }

  const successRate = overview?.stats.successRate30Days ?? null
  const automationBusy = runningAutomationId !== null
  const profileBusy = launchingProfileId !== null

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('dashboard.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('dashboard.subtitle')}</p>
        </div>
        <div className="flex items-center gap-3">
          {overview && (
            <span className="text-xs text-muted-foreground" data-testid="dashboard-updated-at">
              {t('dashboard.updatedAt', { time: formatClock(overview.generatedAt) })}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void load('manual')}
            disabled={refreshing || loading}
            data-testid="dashboard-refresh"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')}
              aria-hidden="true"
            />
            {t('dashboard.refresh')}
          </Button>
        </div>
      </div>

      {loading && !overview ? (
        <div
          className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground"
          data-testid="dashboard-loading"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t('dashboard.loading')}
        </div>
      ) : !overview ? (
        <Alert variant="destructive" data-testid="dashboard-error">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{t('dashboard.error.title')}</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>{error ?? t('dashboard.error.unknown')}</p>
            <Button variant="outline" size="sm" onClick={() => void load('manual')}>
              {t('dashboard.error.retry')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {error && (
            <Alert variant="warning" data-testid="dashboard-refresh-error">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>{t('dashboard.refreshError.title')}</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <section
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
            aria-label={t('dashboard.stats.aria')}
            data-testid="dashboard-stats"
          >
            <StatCard
              testId="stat-automations"
              icon={Workflow}
              label={t('dashboard.stats.automations.label')}
              value={overview.stats.automationCount}
              sub={t('dashboard.stats.automations.sub')}
            />
            <StatCard
              testId="stat-profiles"
              icon={FolderKanban}
              label={t('dashboard.stats.profiles.label')}
              value={overview.stats.profileCount}
              sub={t('dashboard.stats.profiles.sub')}
            />
            <StatCard
              testId="stat-runs7"
              icon={Activity}
              label={t('dashboard.stats.runs7.label')}
              value={overview.stats.runsLast7Days}
              sub={t('dashboard.stats.runs7.sub', { count: overview.stats.runsLast30Days })}
            >
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{t('dashboard.stats.runs7.successRate')}</span>
                  <span className="font-medium text-foreground" data-testid="stat-success-rate">
                    {successRate === null ? '—' : formatPercent(successRate)}
                  </span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  role="presentation"
                  data-testid="stat-success-bar"
                >
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{
                      width: `${successRate === null ? 0 : Math.round(successRate * 100)}%`
                    }}
                  />
                </div>
              </div>
            </StatCard>
            <StatCard
              testId="stat-trash"
              icon={Trash2}
              label={t('dashboard.stats.trash.label')}
              value={t('dashboard.stats.trash.value', { count: overview.trashSummary.count })}
              sub={`${formatSize(overview.trashSummary.sizeBytes)}${
                overview.trashSummary.oldestAt !== undefined
                  ? t('dashboard.stats.trash.oldest', {
                      date: formatDateTime(overview.trashSummary.oldestAt)
                    })
                  : ''
              }`}
            />
            <StatCard
              testId="stat-undo"
              icon={RotateCcw}
              label={t('dashboard.stats.undo.label')}
              value={overview.stats.undoAvailableCount}
              sub={
                overview.stats.undoAvailableCount > 0
                  ? t('dashboard.stats.undo.subAvailable')
                  : t('dashboard.stats.undo.subNone')
              }
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card data-testid="top-automations-card">
              <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
                <div className="space-y-1">
                  <CardTitle className="text-base">{t('dashboard.topAutomations.title')}</CardTitle>
                  <CardDescription>{t('dashboard.topAutomations.description')}</CardDescription>
                </div>
                <Link
                  to="/automations"
                  data-testid="link-all-automations"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t('dashboard.topAutomations.viewAll')}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent className="p-4 pt-2">
                {overview.topAutomations.length === 0 ? (
                  overview.stats.automationCount === 0 ? (
                    <EmptyState
                      testId="empty-automations"
                      title={t('dashboard.topAutomations.emptyNone.title')}
                      description={t('dashboard.topAutomations.emptyNone.description')}
                      to="/automations"
                      actionLabel={t('dashboard.topAutomations.emptyNone.action')}
                    />
                  ) : (
                    <EmptyState
                      testId="empty-automations"
                      title={t('dashboard.topAutomations.emptyRecent.title')}
                      description={t('dashboard.topAutomations.emptyRecent.description')}
                      to="/automations"
                      actionLabel={t('dashboard.topAutomations.emptyNone.action')}
                    />
                  )
                ) : (
                  <ul className="divide-y divide-border" data-testid="top-automations-list">
                    {overview.topAutomations.map((item) => {
                      const available = automationDefs.has(item.automationId)
                      const isRunning = runningAutomationId === item.automationId
                      return (
                        <li
                          key={item.automationId}
                          className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                          data-testid="top-automation-row"
                          data-automation-id={item.automationId}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-medium">{item.name}</span>
                              <StatusBadge status={item.lastStatus} />
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {t('dashboard.topAutomations.rowMeta', {
                                count: item.runCount,
                                date: formatDateTime(item.lastRunAt)
                              })}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={automationBusy || !available}
                            title={
                              available ? undefined : t('dashboard.topAutomations.unavailable')
                            }
                            onClick={() => setConfirmAutomation(item)}
                            data-testid="run-automation-button"
                            data-automation-id={item.automationId}
                          >
                            {isRunning ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isRunning
                              ? t('dashboard.topAutomations.running')
                              : t('dashboard.actions.run')}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card data-testid="frequent-profiles-card">
              <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
                <div className="space-y-1">
                  <CardTitle className="text-base">{t('dashboard.profiles.title')}</CardTitle>
                  <CardDescription>{t('dashboard.profiles.description')}</CardDescription>
                </div>
                <Link
                  to="/workspaces"
                  data-testid="link-all-profiles"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t('dashboard.profiles.viewAll')}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent className="p-4 pt-2">
                {overview.frequentProfiles.length === 0 ? (
                  overview.stats.profileCount === 0 ? (
                    <EmptyState
                      testId="empty-profiles"
                      title={t('dashboard.profiles.emptyNone.title')}
                      description={t('dashboard.profiles.emptyNone.description')}
                      to="/workspaces"
                      actionLabel={t('dashboard.profiles.emptyNone.action')}
                    />
                  ) : (
                    <EmptyState
                      testId="empty-profiles"
                      title={t('dashboard.profiles.emptyRecent.title')}
                      description={t('dashboard.profiles.emptyRecent.description')}
                      to="/workspaces"
                      actionLabel={t('dashboard.profiles.emptyNone.action')}
                    />
                  )
                ) : (
                  <ul className="divide-y divide-border" data-testid="frequent-profiles-list">
                    {overview.frequentProfiles.map((item) => {
                      const available = profileDefs.has(item.profileId)
                      const isLaunching = launchingProfileId === item.profileId
                      return (
                        <li
                          key={item.profileId}
                          className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                          data-testid="frequent-profile-row"
                          data-profile-id={item.profileId}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{item.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {t('dashboard.profiles.rowMeta', {
                                count: item.launchCount,
                                date: formatDateTime(item.lastLaunchAt)
                              })}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={profileBusy || !available}
                            title={available ? undefined : t('dashboard.profiles.unavailable')}
                            onClick={() => void launchProfile(item)}
                            data-testid="launch-profile-button"
                            data-profile-id={item.profileId}
                          >
                            {isLaunching ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isLaunching
                              ? t('dashboard.profiles.launching')
                              : t('dashboard.actions.launch')}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card data-testid="recent-runs-card">
            <CardHeader className="flex-row items-start justify-between gap-2 space-y-0 p-4 pb-2">
              <div className="space-y-1">
                <CardTitle className="text-base">{t('dashboard.recentRuns.title')}</CardTitle>
                <CardDescription>{t('dashboard.recentRuns.description')}</CardDescription>
              </div>
              <Link
                to="/history"
                data-testid="link-all-history"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                {t('dashboard.recentRuns.viewAll')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="p-4 pt-2">
              {overview.recentRuns.length === 0 ? (
                <EmptyState
                  testId="empty-runs"
                  title={t('dashboard.recentRuns.empty.title')}
                  description={t('dashboard.recentRuns.empty.description')}
                  to="/automations"
                  actionLabel={t('dashboard.recentRuns.empty.action')}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-testid="recent-runs-table">
                    <thead>
                      <tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">
                          {t('dashboard.recentRuns.table.time')}
                        </th>
                        <th className="py-2 pr-3 font-medium">
                          {t('dashboard.recentRuns.table.automation')}
                        </th>
                        <th className="py-2 pr-3 font-medium">
                          {t('dashboard.recentRuns.table.status')}
                        </th>
                        <th className="py-2 pr-3 font-medium">
                          {t('dashboard.recentRuns.table.duration')}
                        </th>
                        <th className="py-2 text-right font-medium">
                          {t('dashboard.recentRuns.table.steps')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.recentRuns.map((run) => (
                        <tr
                          key={run.id}
                          className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-accent/50"
                          onClick={() => navigate('/history')}
                          data-testid="recent-run-row"
                          data-run-id={run.id}
                          data-status={run.status}
                        >
                          <td className="whitespace-nowrap py-2 pr-3 text-muted-foreground">
                            {formatDateTime(run.startedAt)}
                          </td>
                          <td className="py-2 pr-3">
                            <Link
                              to="/history"
                              onClick={(event) => event.stopPropagation()}
                              className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                            >
                              {run.automationName}
                            </Link>
                          </td>
                          <td className="py-2 pr-3">
                            <StatusBadge status={run.status} />
                          </td>
                          <td className="whitespace-nowrap py-2 pr-3 text-muted-foreground">
                            {formatDuration(run.durationMs)}
                          </td>
                          <td className="py-2 text-right tabular-nums text-muted-foreground">
                            {run.stepCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Dialog
        open={confirmAutomation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmAutomation(null)
        }}
      >
        {confirmAutomation && (
          <>
            <DialogHeader onClose={() => setConfirmAutomation(null)}>
              <DialogTitle>{t('dashboard.runDialog.title')}</DialogTitle>
              <DialogDescription>
                {t('dashboard.runDialog.description', { name: confirmAutomation.name })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setConfirmAutomation(null)}
                data-testid="confirm-run-cancel"
              >
                {t('common.cancel')}
              </Button>
              <Button
                onClick={() => void runAutomation(confirmAutomation)}
                data-testid="confirm-run-approve"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t('dashboard.actions.run')}
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      <Dialog
        open={askEvent !== null}
        onOpenChange={(open) => {
          if (!open) void answerAsk(false)
        }}
      >
        {askEvent && (
          <>
            <DialogHeader>
              <DialogTitle>{askEvent.title ?? t('dashboard.ask.title')}</DialogTitle>
              <DialogDescription>
                {askEvent.message ?? t('dashboard.ask.message')}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => void answerAsk(false)}
                data-testid="ask-cancel"
              >
                {askEvent.cancelText ?? t('common.cancel')}
              </Button>
              <Button onClick={() => void answerAsk(true)} data-testid="ask-confirm">
                {askEvent.confirmText ?? t('dashboard.ask.confirm')}
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      {toast && <Toast kind={toast.kind} message={toast.message} onClose={() => setToast(null)} />}
    </div>
  )
}
