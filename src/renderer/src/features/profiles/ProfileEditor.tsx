import { useState } from 'react'
import { ArrowDown, ArrowUp, FolderOpen, Plus, Trash2 } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { Select } from '@renderer/components/ui/select'
import type { ProfileAction, WorkProfile, WorkProfileInput } from '../../../../shared/types/api'

interface ProfileEditorProps {
  open: boolean
  profile: WorkProfile | null
  onClose: () => void
  onSave: (profile: WorkProfileInput) => Promise<void>
}

type ActionType = ProfileAction['type']

function newAction(type: ActionType): ProfileAction {
  switch (type) {
    case 'launchApp':
      return { type, name: '' }
    case 'openFolder':
      return { type, path: '' }
    case 'openDocument':
      return { type, path: '' }
    case 'openUrl':
      return { type, url: 'https://' }
    case 'openTerminal':
      return { type }
  }
}

function actionTitle(type: ActionType): string {
  switch (type) {
    case 'launchApp':
      return 'Uygulama başlat'
    case 'openFolder':
      return 'Klasör aç'
    case 'openDocument':
      return 'Belge aç'
    case 'openUrl':
      return 'URL aç'
    case 'openTerminal':
      return 'Terminal aç'
  }
}

export function ProfileEditor({
  open,
  profile,
  onClose,
  onSave
}: ProfileEditorProps): React.JSX.Element {
  const [name, setName] = useState(profile?.name ?? '')
  const [description, setDescription] = useState(profile?.description ?? '')
  const [actions, setActions] = useState<ProfileAction[]>(
    profile?.actions.map((action) => ({ ...action })) ?? []
  )
  const [newType, setNewType] = useState<ActionType>('launchApp')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function updateAction(index: number, patch: Partial<ProfileAction>): void {
    setActions((current) =>
      current.map((action, actionIndex) =>
        actionIndex === index ? ({ ...action, ...patch } as ProfileAction) : action
      )
    )
  }

  function changeType(index: number, type: ActionType): void {
    setActions((current) =>
      current.map((action, actionIndex) => (actionIndex === index ? newAction(type) : action))
    )
  }

  function moveAction(index: number, direction: -1 | 1): void {
    setActions((current) => {
      const target = index + direction
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  async function pickPath(index: number, kind: 'folder' | 'document' | 'app'): Promise<void> {
    const result =
      kind === 'folder'
        ? await window.api.files.pickFolder()
        : kind === 'document'
          ? await window.api.files.pickFiles()
          : await window.api.profiles.pickApp()
    if (!result.ok) {
      setError(result.error)
      return
    }
    const selected = Array.isArray(result.data) ? result.data[0] : result.data
    if (!selected) return
    const action = actions[index]
    if (!action) return
    if (action.type === 'launchApp') updateAction(index, { path: selected })
    else if (action.type === 'openFolder' || action.type === 'openDocument')
      updateAction(index, { path: selected })
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await onSave({
        name: name.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        actions
      })
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Profil kaydedilemedi')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !busy) onClose()
      }}
    >
      <form onSubmit={submit} className="flex min-h-0 flex-col">
        <DialogHeader onClose={onClose} closeDisabled={busy}>
          <DialogTitle>{profile ? 'Profili düzenle' : 'Yeni profil'}</DialogTitle>
          <DialogDescription>
            Çalışma alanını ve sırayla uygulanacak adımları belirleyin.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-red-200"
            >
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm">
              <span className="text-muted-foreground">Profil adı</span>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={120}
                placeholder="Örn. Proje geliştirme"
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="text-muted-foreground">Açıklama</span>
              <Input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                placeholder="İsteğe bağlı"
              />
            </label>
          </div>

          <section className="space-y-3" aria-label="Profil adımları">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">
                  Adımlar <span className="text-muted-foreground">({actions.length})</span>
                </h3>
                <p className="text-xs text-muted-foreground">Adımlar sırayla çalıştırılır.</p>
              </div>
              <div className="flex gap-2">
                <Select
                  aria-label="Eklenecek adım türü"
                  value={newType}
                  onChange={(event) => setNewType(event.target.value as ActionType)}
                  className="w-44"
                >
                  <option value="launchApp">Uygulama başlat</option>
                  <option value="openFolder">Klasör aç</option>
                  <option value="openDocument">Belge aç</option>
                  <option value="openUrl">URL aç</option>
                  <option value="openTerminal">Terminal aç</option>
                </Select>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setActions((current) => [...current, newAction(newType)])}
                >
                  <Plus aria-hidden="true" /> Adım ekle
                </Button>
              </div>
            </div>

            {actions.length === 0 && (
              <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Henüz adım yok. Yukarıdan bir adım ekleyin.
              </p>
            )}
            <div className="space-y-3">
              {actions.map((action, index) => (
                <div
                  key={`${index}-${action.type}`}
                  className="space-y-3 rounded-lg border border-border bg-background/50 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">
                        {index + 1}
                      </span>
                      <span className="text-sm font-medium">{actionTitle(action.type)}</span>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Adımı yukarı taşı"
                        title="Yukarı"
                        disabled={index === 0}
                        onClick={() => moveAction(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Adımı aşağı taşı"
                        title="Aşağı"
                        disabled={index === actions.length - 1}
                        onClick={() => moveAction(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Adımı sil"
                        title="Adımı sil"
                        onClick={() =>
                          setActions((current) =>
                            current.filter((_, actionIndex) => actionIndex !== index)
                          )
                        }
                      >
                        <Trash2 className="text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1.5 text-sm">
                      <span className="text-muted-foreground">Adım türü</span>
                      <Select
                        value={action.type}
                        onChange={(event) => changeType(index, event.target.value as ActionType)}
                      >
                        <option value="launchApp">Uygulama başlat</option>
                        <option value="openFolder">Klasör aç</option>
                        <option value="openDocument">Belge aç</option>
                        <option value="openUrl">URL aç</option>
                        <option value="openTerminal">Terminal aç</option>
                      </Select>
                    </label>
                    {action.type === 'launchApp' && (
                      <>
                        <label className="space-y-1.5 text-sm">
                          <span className="text-muted-foreground">Uygulama adı</span>
                          <Input
                            value={action.name}
                            onChange={(event) => updateAction(index, { name: event.target.value })}
                            placeholder="code veya uygulama adı"
                            required
                          />
                        </label>
                        <div className="space-y-1.5 text-sm sm:col-span-2">
                          <label className="text-muted-foreground">
                            Uygulama yolu (isteğe bağlı)
                          </label>
                          <div className="flex gap-2">
                            <Input
                              value={action.path ?? ''}
                              onChange={(event) =>
                                updateAction(index, { path: event.target.value || undefined })
                              }
                              placeholder="Boşsa uygulama adıyla aranır"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void pickPath(index, 'app')}
                            >
                              <FolderOpen /> Seç
                            </Button>
                          </div>
                        </div>
                        <label className="space-y-1.5 text-sm sm:col-span-2">
                          <span className="text-muted-foreground">
                            Argümanlar (her satır bir argüman)
                          </span>
                          <textarea
                            className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            value={(action.args ?? []).join('\n')}
                            onChange={(event) =>
                              updateAction(index, {
                                args: event.target.value
                                  ? event.target.value.split('\n')
                                  : undefined
                              })
                            }
                            placeholder="--new-window"
                          />
                        </label>
                      </>
                    )}
                    {(action.type === 'openFolder' || action.type === 'openDocument') && (
                      <div className="space-y-1.5 text-sm sm:col-span-2">
                        <label className="text-muted-foreground">
                          {action.type === 'openFolder' ? 'Klasör yolu' : 'Belge yolu'}
                        </label>
                        <div className="flex gap-2">
                          <Input
                            value={action.path}
                            onChange={(event) => updateAction(index, { path: event.target.value })}
                            placeholder="Tam yol"
                            required
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              void pickPath(
                                index,
                                action.type === 'openFolder' ? 'folder' : 'document'
                              )
                            }
                          >
                            <FolderOpen /> Seç
                          </Button>
                        </div>
                      </div>
                    )}
                    {action.type === 'openUrl' && (
                      <label className="space-y-1.5 text-sm sm:col-span-2">
                        <span className="text-muted-foreground">Web adresi (http/https)</span>
                        <Input
                          type="text"
                          value={action.url}
                          onChange={(event) => updateAction(index, { url: event.target.value })}
                          placeholder="https://example.com"
                          required
                        />
                      </label>
                    )}
                    {action.type === 'openTerminal' && (
                      <div className="space-y-1.5 text-sm sm:col-span-2">
                        <label className="text-muted-foreground">
                          Başlangıç klasörü (isteğe bağlı)
                        </label>
                        <div className="flex gap-2">
                          <Input
                            value={action.cwd ?? ''}
                            onChange={(event) =>
                              updateAction(index, { cwd: event.target.value || undefined })
                            }
                            placeholder="Varsayılan klasör"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => void pickPath(index, 'folder')}
                          >
                            <FolderOpen /> Seç
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            İptal
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Kaydediliyor…' : 'Kaydet'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
