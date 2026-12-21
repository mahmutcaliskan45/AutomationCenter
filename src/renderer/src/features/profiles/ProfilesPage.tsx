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
import type {
  ProfileAction,
  ProfileCheckResult,
  ProfileRunResult,
  WorkProfile,
  WorkProfileInput
} from '../../../../shared/types/api'
import { ProfileEditor } from './ProfileEditor'

type BusyAction = string | null

function actionSummary(action: ProfileAction): string {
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
      return action.cwd || 'Varsayılan klasör'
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
      setError(loadError instanceof Error ? loadError.message : 'Profiller yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [])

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
      setError(checkError instanceof Error ? checkError.message : 'Profil kontrol edilemedi')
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
      setError(runError instanceof Error ? runError.message : 'Profil çalıştırılamadı')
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
      setError(runError instanceof Error ? runError.message : 'Profil kontrol edilemedi')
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
      setError(deleteError instanceof Error ? deleteError.message : 'Profil silinemedi')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Çalışma Alanları</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Uygulama, klasör, belge ve web sayfalarını tek tıkla hazırlayın.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus aria-hidden="true" /> Yeni Profil
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>İşlem tamamlanamadı</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Profiller yükleniyor…
        </div>
      ) : profiles.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="rounded-full bg-primary/10 p-3 text-primary">
              <AppWindow className="size-6" />
            </div>
            <div>
              <h2 className="font-medium">Henüz çalışma profili yok</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                İhtiyacınız olan uygulama ve klasörleri bir profile ekleyin.
              </p>
            </div>
            <Button variant="secondary" onClick={openCreate}>
              <Plus aria-hidden="true" /> İlk profili oluştur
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
                      {profile.description || 'Açıklama eklenmedi'}
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">{profile.actions.length} adım</Badge>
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
                        <span className="truncate">{actionSummary(action)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-muted-foreground">Çalıştırılacak adım yok.</p>
                )}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy !== null}
                      onClick={() => void handleCheck(profile)}
                    >
                      <ClipboardCheck aria-hidden="true" /> Kontrol Et
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy !== null}
                      onClick={() => void handleRun(profile)}
                    >
                      <Play aria-hidden="true" /> Çalıştır
                    </Button>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Düzenle"
                      aria-label={`${profile.name} profilini düzenle`}
                      disabled={busy !== null}
                      onClick={() => openEdit(profile)}
                    >
                      <PencilLine aria-hidden="true" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Sil"
                      aria-label={`${profile.name} profilini sil`}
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
          <DialogTitle>Profil kontrolü: {checkReport?.profile.name}</DialogTitle>
          <DialogDescription>
            {checkReport?.result.ok
              ? 'Tüm adımlar hazır.'
              : 'Çalıştırmadan önce aşağıdaki durumları inceleyin.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {checkReport?.result.ok && (
            <Alert variant="success">
              <ClipboardCheck aria-hidden="true" />
              <AlertTitle>Hazır</AlertTitle>
              <AlertDescription>
                Uygulamalar bulundu ve yollar güvenlik kontrolünden geçti.
              </AlertDescription>
            </Alert>
          )}
          {Boolean(checkReport?.result.missingApps.length) && (
            <Alert variant="warning">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>Eksik uygulamalar</AlertTitle>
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
              <AlertTitle>Geçersiz adımlar</AlertTitle>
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
          <Button onClick={() => setCheckReport(null)}>Kapat</Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={pendingMissingRun !== null}
        onOpenChange={(open) => {
          if (!open) setPendingMissingRun(null)
        }}
      >
        <DialogHeader onClose={() => setPendingMissingRun(null)}>
          <DialogTitle>Eksik uygulamalar var</DialogTitle>
          <DialogDescription>
            {pendingMissingRun?.profile.name} profilindeki eksik uygulama adımları atlanacak. Diğer
            adımları çalıştırmak istiyor musunuz?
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
            İptal
          </Button>
          <Button
            onClick={() => {
              const profile = pendingMissingRun?.profile
              setPendingMissingRun(null)
              if (profile) void executeRun(profile, true)
            }}
          >
            Eksikleri atla ve çalıştır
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
          <DialogTitle>Çalıştırma raporu: {runReport?.profile.name}</DialogTitle>
          <DialogDescription>
            {runReport?.result.ok
              ? 'Profil başarıyla çalıştırıldı.'
              : 'Profil kısmen çalıştırıldı veya bazı adımlar başarısız oldu.'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-md border border-border p-3">
              <span className="text-muted-foreground">Başlatılan</span>
              <p className="mt-1 text-lg font-semibold">{runReport?.result.started ?? 0}</p>
            </div>
            <div className="rounded-md border border-border p-3">
              <span className="text-muted-foreground">Başarısız</span>
              <p className="mt-1 text-lg font-semibold">{runReport?.result.failed ?? 0}</p>
            </div>
          </div>
          {runReport?.result.missingApps.length ? (
            <Alert variant="warning">
              <AlertTitle>Atlanan uygulamalar</AlertTitle>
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
                    ? 'Başlatıldı'
                    : detail.status === 'skipped'
                      ? 'Atlandı'
                      : 'Hata'}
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
          <Button onClick={() => setRunReport(null)}>Kapat</Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogHeader onClose={() => setDeleteTarget(null)}>
          <DialogTitle>Profili sil?</DialogTitle>
          <DialogDescription>
            “{deleteTarget?.name}” profili kalıcı olarak silinecek. Bu işlem geri alınamaz.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">Silme işlemini onaylıyor musunuz?</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            İptal
          </Button>
          <Button
            variant="destructive"
            disabled={busy !== null}
            onClick={() => void confirmDelete()}
          >
            {busy === `delete:${deleteTarget?.id}` ? 'Siliniyor…' : 'Profili sil'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  )
}
