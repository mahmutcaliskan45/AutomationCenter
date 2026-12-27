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
import { useTranslation, type TranslateFn } from '@renderer/hooks/useTranslation'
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

function actionTitle(type: ActionType, t: TranslateFn): string {
  switch (type) {
    case 'launchApp':
      return t('profiles.editor.action.launchApp.label')
    case 'openFolder':
      return t('profiles.editor.action.openFolder.label')
    case 'openDocument':
      return t('profiles.editor.action.openDocument.label')
    case 'openUrl':
      return t('profiles.editor.action.openUrl.label')
    case 'openTerminal':
      return t('profiles.editor.action.openTerminal.label')
  }
}

export function ProfileEditor({
  open,
  profile,
  onClose,
  onSave
}: ProfileEditorProps): React.JSX.Element {
  const { t } = useTranslation()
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
      setError(saveError instanceof Error ? saveError.message : t('profiles.editor.saveFailed'))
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
          <DialogTitle>
            {profile ? t('profiles.editor.titleEdit') : t('profiles.editor.titleCreate')}
          </DialogTitle>
          <DialogDescription>{t('profiles.editor.description')}</DialogDescription>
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
              <span className="text-muted-foreground">{t('profiles.editor.nameLabel')}</span>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={120}
                placeholder={t('profiles.editor.namePlaceholder')}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="text-muted-foreground">{t('profiles.editor.descriptionLabel')}</span>
              <Input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={500}
                placeholder={t('profiles.editor.descriptionPlaceholder')}
              />
            </label>
          </div>

          <section className="space-y-3" aria-label={t('profiles.editor.stepsAria')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">
                  {t('profiles.editor.stepsTitle')}{' '}
                  <span className="text-muted-foreground">({actions.length})</span>
                </h3>
                <p className="text-xs text-muted-foreground">{t('profiles.editor.stepsHint')}</p>
              </div>
              <div className="flex gap-2">
                <Select
                  aria-label={t('profiles.editor.newStepTypeAria')}
                  value={newType}
                  onChange={(event) => setNewType(event.target.value as ActionType)}
                  className="w-44"
                >
                  <option value="launchApp">{t('profiles.editor.action.launchApp.label')}</option>
                  <option value="openFolder">{t('profiles.editor.action.openFolder.label')}</option>
                  <option value="openDocument">
                    {t('profiles.editor.action.openDocument.label')}
                  </option>
                  <option value="openUrl">{t('profiles.editor.action.openUrl.label')}</option>
                  <option value="openTerminal">
                    {t('profiles.editor.action.openTerminal.label')}
                  </option>
                </Select>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setActions((current) => [...current, newAction(newType)])}
                >
                  <Plus aria-hidden="true" /> {t('profiles.editor.addStep')}
                </Button>
              </div>
            </div>

            {actions.length === 0 && (
              <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                {t('profiles.editor.emptySteps')}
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
                      <span className="text-sm font-medium">{actionTitle(action.type, t)}</span>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('profiles.editor.moveUpAria')}
                        title={t('profiles.editor.moveUp')}
                        disabled={index === 0}
                        onClick={() => moveAction(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('profiles.editor.moveDownAria')}
                        title={t('profiles.editor.moveDown')}
                        disabled={index === actions.length - 1}
                        onClick={() => moveAction(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('profiles.editor.removeAria')}
                        title={t('profiles.editor.remove')}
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
                      <span className="text-muted-foreground">
                        {t('profiles.editor.stepTypeLabel')}
                      </span>
                      <Select
                        value={action.type}
                        onChange={(event) => changeType(index, event.target.value as ActionType)}
                      >
                        <option value="launchApp">
                          {t('profiles.editor.action.launchApp.label')}
                        </option>
                        <option value="openFolder">
                          {t('profiles.editor.action.openFolder.label')}
                        </option>
                        <option value="openDocument">
                          {t('profiles.editor.action.openDocument.label')}
                        </option>
                        <option value="openUrl">{t('profiles.editor.action.openUrl.label')}</option>
                        <option value="openTerminal">
                          {t('profiles.editor.action.openTerminal.label')}
                        </option>
                      </Select>
                    </label>
                    {action.type === 'launchApp' && (
                      <>
                        <label className="space-y-1.5 text-sm">
                          <span className="text-muted-foreground">
                            {t('profiles.editor.appNameLabel')}
                          </span>
                          <Input
                            value={action.name}
                            onChange={(event) => updateAction(index, { name: event.target.value })}
                            placeholder={t('profiles.editor.appNamePlaceholder')}
                            required
                          />
                        </label>
                        <div className="space-y-1.5 text-sm sm:col-span-2">
                          <label className="text-muted-foreground">
                            {t('profiles.editor.appPathLabel')}
                          </label>
                          <div className="flex gap-2">
                            <Input
                              value={action.path ?? ''}
                              onChange={(event) =>
                                updateAction(index, { path: event.target.value || undefined })
                              }
                              placeholder={t('profiles.editor.appPathPlaceholder')}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void pickPath(index, 'app')}
                            >
                              <FolderOpen /> {t('profiles.editor.pick')}
                            </Button>
                          </div>
                        </div>
                        <label className="space-y-1.5 text-sm sm:col-span-2">
                          <span className="text-muted-foreground">
                            {t('profiles.editor.argsLabel')}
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
                            placeholder={t('profiles.editor.argsPlaceholder')}
                          />
                        </label>
                      </>
                    )}
                    {(action.type === 'openFolder' || action.type === 'openDocument') && (
                      <div className="space-y-1.5 text-sm sm:col-span-2">
                        <label className="text-muted-foreground">
                          {action.type === 'openFolder'
                            ? t('profiles.editor.folderPathLabel')
                            : t('profiles.editor.documentPathLabel')}
                        </label>
                        <div className="flex gap-2">
                          <Input
                            value={action.path}
                            onChange={(event) => updateAction(index, { path: event.target.value })}
                            placeholder={t('profiles.editor.pathPlaceholder')}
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
                            <FolderOpen /> {t('profiles.editor.pick')}
                          </Button>
                        </div>
                      </div>
                    )}
                    {action.type === 'openUrl' && (
                      <label className="space-y-1.5 text-sm sm:col-span-2">
                        <span className="text-muted-foreground">
                          {t('profiles.editor.urlLabel')}
                        </span>
                        <Input
                          type="text"
                          value={action.url}
                          onChange={(event) => updateAction(index, { url: event.target.value })}
                          placeholder={t('profiles.editor.urlPlaceholder')}
                          required
                        />
                      </label>
                    )}
                    {action.type === 'openTerminal' && (
                      <div className="space-y-1.5 text-sm sm:col-span-2">
                        <label className="text-muted-foreground">
                          {t('profiles.editor.cwdLabel')}
                        </label>
                        <div className="flex gap-2">
                          <Input
                            value={action.cwd ?? ''}
                            onChange={(event) =>
                              updateAction(index, { cwd: event.target.value || undefined })
                            }
                            placeholder={t('profiles.editor.cwdPlaceholder')}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => void pickPath(index, 'folder')}
                          >
                            <FolderOpen /> {t('profiles.editor.pick')}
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
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? t('profiles.editor.saving') : t('common.save')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
