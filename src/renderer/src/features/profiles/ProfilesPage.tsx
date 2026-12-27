import { useCallback, useEffect, useState } from 'react'
import {
  AppWindow,
  CircleAlert,
  ClipboardCheck,
  FolderOpen,
  Globe2,
  Loader2,
  PencilLine,
  Play,
  Plus,
  Terminal,
  Trash2
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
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
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { Badge } from '@renderer/components/ui/badge'
import { useTranslation, type TranslateFn } from '@renderer/hooks/useTranslation'
import type {
  ProfileAction,
  ProfileCheckResult,
  ProfileRunResult,
  WorkProfile,
  WorkProfileInput
} from '../../../../shared/types/api'
import { ProfileEditor } from './ProfileEditor'

type BusyAction = string | null

function actionSummary(action: ProfileAction, t: TranslateFn): string {
  switch (action.type) {
    case 'launchApp':
      return action.name
    case 'openFolder':
      return action.path
    case 'openDocument':
      return action.path
    case 'openUrl':
      return action.url
    case 'openTerminal':
      return action.cwd || t('profiles.actionSummary.defaultCwd')
  }
}

function ActionIcon({ type }: { type: ProfileAction['type'] }): React.JSX.Element {
  if (type === 'launchApp') return <AppWindow className="size-4" aria-hidden="true" />
  if (type === 'openFolder' || type === 'openDocument')
    return <FolderOpen className="size-4" aria-hidden="true" />
  if (type === 'openUrl') return <Globe2 className="size-4" aria-hidden="true" />
  return <Terminal className="size-4" aria-hidden="true" />
}

export function ProfilesPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [profiles, setProfiles] = useState<WorkProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<BusyAction>(null)
  const [error, setError] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<WorkProfile | null>(null)
  const [checkReport, setCheckReport] = useState<{
    profile: WorkProfile
    result: ProfileCheckResult
  } | null>(null)
  const [runReport, setRunReport] = useState<{
    profile: WorkProfile
    result: ProfileRunResult
  } | null>(null)
  const [pendingMissingRun, setPendingMissingRun] = useState<{
    profile: WorkProfile
    missingApps: ProfileCheckResult['missingApps']
  } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<WorkProfile | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      const result = await window.api.profiles.list()
      if (!result.ok) {
        setError(result.error)
        return
      }
      setProfiles(result.data)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t('profiles.error.loadFailed'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [refresh])

  function openCreate(): void {
    setEditing(null)
    setEditorOpen(true)
  }

  function openEdit(profile: WorkProfile): void {
    setEditing(profile)
    setEditorOpen(true)
  }

  async function saveProfile(input: WorkProfileInput): Promise<void> {
    const result = editing
      ? await window.api.profiles.update(editing.id, input)
      : await window.api.profiles.create(input)
    if (!result.ok) throw new Error(result.error)
    setEditorOpen(false)
    setEditing(null)
    await refresh()
  }

  async function handleCheck(profile: WorkProfile): Promise<void> {
    setError(null)
    setBusy(`check:${profile.id}`)
    try {
      const result = await window.api.profiles.check(profile)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setCheckReport({ profile, result: result.data })
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : t('profiles.error.checkFailed'))
    } finally {
      setBusy(null)
    }
  }

  async function executeRun(profile: WorkProfile, skipMissing: boolean): Promise<void> {
    setBusy(`run:${profile.id}`)
    setError(null)
    try {
      const result = await window.api.profiles.run(profile, { skipMissing })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setRunReport({ profile, result: result.data })
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : t('profiles.error.runFailed'))
    } finally {
      setBusy(null)
    }
  }

  async function handleRun(profile: WorkProfile): Promise<void> {
    setError(null)
    setBusy(`check:${profile.id}`)
    try {
      const checked = await window.api.profiles.check(profile)
      if (!checked.ok) {
        setError(checked.error)
        return
      }
      if (checked.data.invalidActions.length > 0) {
        setCheckReport({ profile, result: checked.data })
        return
      }
      if (checked.data.missingApps.length > 0) {
        setPendingMissingRun({ profile, missingApps: checked.data.missingApps })
        return
      }
      await executeRun(profile, false)
    } catch (runError) {
      setError(runError instanceof Error ? runError.message : t('profiles.error.checkFailed'))
    } finally {
      setBusy(null)
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) return
    setBusy(`delete:${deleteTarget.id}`)
    try {
      const result = await window.api.profiles.delete(deleteTarget.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDeleteTarget(null)
      await refresh()
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : t('profiles.error.deleteFailed')
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('profiles.page.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('profiles.page.description')}</p>
        </div>
        <Button onClick={openCreate}>
          <Plus aria-hidden="true" /> {t('profiles.page.new')}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{t('profiles.page.errorTitle')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {t('profiles.loading')}
        </div>
      ) : profiles.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-full bg-primary/10 p-3 text-primary">
              <AppWindow className="size-6" />
            </div>
            <div>
              <h2 className="font-medium">{t('profiles.empty.title')}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('profiles.empty.description')}
              </p>
            </div>
            <Button variant="secondary" onClick={openCreate}>
              <Plus aria-hidden="true" /> {t('profiles.empty.action')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {profiles.map((profile) => (
            <Card key={profile.id} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="truncate">{profile.name}</CardTitle>
                    <CardDescription className="mt-1 line-clamp-2">
                      {profile.description || t('profiles.card.noDescription')}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">
                    {t('profiles.card.stepCount', { count: profile.actions.length })}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                {profile.actions.length > 0 ? (
                  <ol className="space-y-2">
                    {profile.actions.map((action, index) => (
                      <li
                        key={`${index}-${action.type}`}
                        className="flex min-w-0 items-center gap-2 text-sm"
                      >
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground">
                          {index + 1}
                        </span>
                        <ActionIcon type={action.type} />
                        <span className="truncate">{actionSummary(action, t)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('profiles.card.noActions')}</p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy !== null}
                      onClick={() => void handleCheck(profile)}
                    >
                      <ClipboardCheck aria-hidden="true" /> {t('profiles.action.check')}
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void handleRun(profile)}
                    >
                      <Play aria-hidden="true" /> {t('profiles.action.run')}
                    </Button>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      title={t('profiles.action.edit')}
                      aria-label={t('profiles.action.editAria', { name: profile.name })}
                      disabled={busy !== null}
                      onClick={() => openEdit(profile)}
                    >
                      <PencilLine aria-hidden="true" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title={t('profiles.action.delete')}
                      aria-label={t('profiles.action.deleteAria', { name: profile.name })}
                      disabled={busy !== null}
                      onClick={() => setDeleteTarget(profile)}
                    >
                      <Trash2 className="text-destructive" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editorOpen && (
        <ProfileEditor
          open
          profile={editing}
          onClose={() => setEditorOpen(false)}
          onSave={saveProfile}
        />
      )}

      <Dialog
        open={checkReport !== null}
        onOpenChange={(open) => {
          if (!open) setCheckReport(null)
        }}
      >
        <DialogHeader onClose={() => setCheckReport(null)}>
          <DialogTitle>
            {t('profiles.check.title', { name: checkReport?.profile.name ?? '' })}
          </DialogTitle>
          <DialogDescription>
            {checkReport?.result.ok
              ? t('profiles.check.descriptionOk')
              : t('profiles.check.descriptionIssues')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {checkReport?.result.ok && (
            <Alert variant="success">
              <ClipboardCheck aria-hidden="true" />
              <AlertTitle>{t('profiles.check.readyTitle')}</AlertTitle>
              <AlertDescription>{t('profiles.check.readyDescription')}</AlertDescription>
            </Alert>
          )}
          {Boolean(checkReport?.result.missingApps.length) && (
            <Alert variant="warning">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>{t('profiles.check.missingApps')}</AlertTitle>
              <AlertDescription>
                <ul className="mt-2 list-inside list-disc">
                  {checkReport?.result.missingApps.map((app, index) => (
                    <li key={`${app.name}-${index}`}>
                      {app.name}
                      {app.path ? ` — ${app.path}` : ''}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
          {Boolean(checkReport?.result.invalidActions.length) && (
            <Alert variant="destructive">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>{t('profiles.check.invalidTitle')}</AlertTitle>
              <AlertDescription>
                <ul className="mt-2 list-inside list-disc">
                  {checkReport?.result.invalidActions.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={() => setCheckReport(null)}>{t('profiles.dialog.close')}</Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={pendingMissingRun !== null}
        onOpenChange={(open) => {
          if (!open) setPendingMissingRun(null)
        }}
      >
        <DialogHeader onClose={() => setPendingMissingRun(null)}>
          <DialogTitle>{t('profiles.check.missingRunTitle')}</DialogTitle>
          <DialogDescription>
            {t('profiles.check.missingRunDescription', {
              name: pendingMissingRun?.profile.name ?? ''
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
            {pendingMissingRun?.missingApps.map((app, index) => (
              <li key={`${app.name}-${index}`}>{app.name}</li>
            ))}
          </ul>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPendingMissingRun(null)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              const profile = pendingMissingRun?.profile
              setPendingMissingRun(null)
              if (profile) void executeRun(profile, true)
            }}
          >
            {t('profiles.check.skipMissingRun')}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={runReport !== null}
        onOpenChange={(open) => {
          if (!open) setRunReport(null)
        }}
      >
        <DialogHeader onClose={() => setRunReport(null)}>
          <DialogTitle>
            {t('profiles.run.title', { name: runReport?.profile.name ?? '' })}
          </DialogTitle>
          <DialogDescription>
            {runReport?.result.ok
              ? t('profiles.run.descriptionOk')
              : t('profiles.run.descriptionPartial')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-md border border-border p-3">
              <span className="text-muted-foreground">{t('profiles.run.started')}</span>
              <p className="mt-1 text-lg font-semibold">{runReport?.result.started ?? 0}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <span className="text-muted-foreground">{t('profiles.run.failed')}</span>
              <p className="mt-1 text-lg font-semibold">{runReport?.result.failed ?? 0}</p>
            </div>
          </div>
          {runReport?.result.missingApps.length ? (
            <Alert variant="warning">
              <AlertTitle>{t('profiles.run.skippedAppsTitle')}</AlertTitle>
              <AlertDescription>
                {runReport.result.missingApps.map((app) => app.name).join(', ')}
              </AlertDescription>
            </Alert>
          ) : null}
          <ol className="space-y-2">
            {runReport?.result.details.map((detail) => (
              <li
                key={`${detail.index}-${detail.type}`}
                className="flex items-start gap-2 rounded-md border border-border p-3 text-sm"
              >
                <Badge variant={detail.status === 'started' ? 'secondary' : 'outline'}>
                  {detail.status === 'started'
                    ? t('profiles.run.statusStarted')
                    : detail.status === 'skipped'
                      ? t('profiles.run.statusSkipped')
                      : t('profiles.run.statusError')}
                </Badge>
                <div>
                  <span className="font-medium">
                    {detail.index + 1}. {detail.type}
                  </span>
                  <p className="mt-1 text-muted-foreground">{detail.message}</p>
                </div>
              </li>
            ))}
          </ol>
        </DialogBody>
        <DialogFooter>
          <Button onClick={() => setRunReport(null)}>{t('profiles.dialog.close')}</Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogHeader onClose={() => setDeleteTarget(null)}>
          <DialogTitle>{t('profiles.delete.title')}</DialogTitle>
          <DialogDescription>
            {t('profiles.delete.description', { name: deleteTarget?.name ?? '' })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">{t('profiles.delete.confirmQuestion')}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={busy !== null}
            onClick={() => void confirmDelete()}
          >
            {busy === `delete:${deleteTarget?.id}`
              ? t('profiles.delete.deleting')
              : t('profiles.delete.confirm')}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  )
}
