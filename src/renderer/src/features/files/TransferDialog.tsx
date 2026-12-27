import { useState } from 'react'
import { ArrowRightLeft, CircleAlert, Copy, FolderOpen, Loader2 } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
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
import { useTranslation } from '@renderer/hooks/useTranslation'
import type {
  DryRunResult,
  FileEntry,
  FileOperationReport,
  OverwritePolicy
} from '../../../../shared/types/api'
import { PreviewView } from './PreviewView'
import { errorText } from './fileFormat'

interface TransferDialogProps {
  mode: 'move' | 'copy'
  sources: FileEntry[]
  onOpenChange: (open: boolean) => void
  onCompleted: (report: FileOperationReport) => void
}

type BusyKind = 'browse' | 'preview' | 'execute' | null

export function TransferDialog({
  mode,
  sources,
  onOpenChange,
  onCompleted
}: TransferDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const [targetDir, setTargetDir] = useState('')
  const [overwrite, setOverwrite] = useState<OverwritePolicy>('ask')
  const [createTargetIfMissing, setCreateTargetIfMissing] = useState(false)
  const [preserveTimestamps, setPreserveTimestamps] = useState(true)
  const [preview, setPreview] = useState<DryRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<BusyKind>(null)

  const sourcePaths = sources.map((source) => source.path)
  const title = mode === 'move' ? t('files.transfer.title.move') : t('files.transfer.title.copy')
  const confirmLabel =
    mode === 'move' ? t('files.transfer.confirm.move') : t('files.transfer.confirm.copy')
  const hasPlanned = preview !== null && preview.planned.length > 0

  function invalidatePreview(): void {
    setPreview(null)
    setError(null)
  }

  function handleOpenChange(next: boolean): void {
    if (!next && busy === 'execute') return
    onOpenChange(next)
  }

  async function handleBrowse(): Promise<void> {
    setBusy('browse')
    setError(null)
    try {
      const result = await window.api.files.pickFolder()
      if (!result.ok) {
        setError(result.error)
        return
      }
      if (result.data) {
        setTargetDir(result.data)
        setPreview(null)
      }
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
    }
  }

  async function handlePreview(): Promise<void> {
    const dir = targetDir.trim()
    if (!dir) {
      setError(t('files.transfer.error.targetRequired'))
      return
    }
    setBusy('preview')
    setError(null)
    try {
      if (mode === 'move') {
        const result = await window.api.files.previewMove(sourcePaths, dir, {
          overwrite,
          createTargetIfMissing
        })
        if (!result.ok) {
          setPreview(null)
          setError(result.error)
          return
        }
        setPreview(result.data)
      } else {
        const result = await window.api.files.previewCopy(sourcePaths, dir, {
          overwrite,
          createTargetIfMissing,
          preserveTimestamps
        })
        if (!result.ok) {
          setPreview(null)
          setError(result.error)
          return
        }
        setPreview(result.data)
      }
    } catch (err) {
      setPreview(null)
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
    }
  }

  async function handleConfirm(): Promise<void> {
    if (!preview || preview.planned.length === 0) return
    const dir = targetDir.trim()
    setBusy('execute')
    setError(null)
    try {
      const result =
        mode === 'move'
          ? await window.api.files.move(sourcePaths, dir, { overwrite, createTargetIfMissing })
          : await window.api.files.copy(sourcePaths, dir, {
              overwrite,
              createTargetIfMissing,
              preserveTimestamps
            })
      if (!result.ok) {
        setError(result.error)
        return
      }
      onCompleted(result.data)
      onOpenChange(false)
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open onOpenChange={handleOpenChange} className="max-w-3xl">
      <DialogHeader onClose={() => handleOpenChange(false)} closeDisabled={busy === 'execute'}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {t('files.transfer.description', { count: sources.length })}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-4">
        {error && (
          <Alert variant="destructive" data-testid="transfer-error">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>{t('files.dialog.errorTitle')}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="transfer-target" className="text-xs font-medium text-muted-foreground">
            {t('files.transfer.target.label')}
          </label>
          <div className="flex gap-2">
            <Input
              id="transfer-target"
              data-testid="transfer-target-input"
              placeholder={t('files.transfer.target.placeholder')}
              value={targetDir}
              onChange={(event) => {
                setTargetDir(event.target.value)
                invalidatePreview()
              }}
              disabled={busy !== null}
              className="font-mono text-xs"
            />
            <Button
              variant="outline"
              data-testid="transfer-browse-button"
              onClick={() => void handleBrowse()}
              disabled={busy !== null}
            >
              {busy === 'browse' ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <FolderOpen aria-hidden="true" />
              )}
              {t('files.transfer.browse')}
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="transfer-overwrite"
              className="text-xs font-medium text-muted-foreground"
            >
              {t('files.transfer.conflict.label')}
            </label>
            <Select
              id="transfer-overwrite"
              data-testid="transfer-overwrite-select"
              value={overwrite}
              onChange={(event) => {
                setOverwrite(event.target.value as OverwritePolicy)
                invalidatePreview()
              }}
              disabled={busy !== null}
            >
              <option value="ask">{t('files.transfer.conflict.ask')}</option>
              <option value="skip">{t('files.transfer.conflict.skip')}</option>
              <option value="rename">{t('files.transfer.conflict.rename')}</option>
              <option value="overwrite">{t('files.transfer.conflict.overwrite')}</option>
            </Select>
          </div>

          <div className="flex flex-col justify-end gap-2 text-xs">
            <label className="flex w-fit cursor-pointer items-center gap-2">
              <Checkbox
                data-testid="transfer-create-target"
                checked={createTargetIfMissing}
                onChange={(event) => {
                  setCreateTargetIfMissing(event.target.checked)
                  invalidatePreview()
                }}
                disabled={busy !== null}
              />
              {t('files.transfer.createTarget')}
            </label>
            {mode === 'copy' ? (
              <label className="flex w-fit cursor-pointer items-center gap-2">
                <Checkbox
                  data-testid="transfer-preserve-timestamps"
                  checked={preserveTimestamps}
                  onChange={(event) => setPreserveTimestamps(event.target.checked)}
                  disabled={busy !== null}
                />
                {t('files.transfer.preserveTimestamps')}
              </label>
            ) : (
              <span className="text-muted-foreground">
                {t('files.transfer.moveKeepsTimestamps')}
              </span>
            )}
          </div>
        </div>

        {busy === 'preview' && (
          <div
            className="flex items-center gap-2 text-sm text-muted-foreground"
            data-testid="transfer-preview-busy"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('files.dialog.preparingPreview')}
          </div>
        )}
        {busy === 'execute' && (
          <div
            className="flex items-center gap-2 text-sm text-muted-foreground"
            data-testid="transfer-busy"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('files.dialog.working')}
          </div>
        )}

        {preview && <PreviewView preview={preview} />}
      </DialogBody>

      <DialogFooter>
        <Button
          variant="secondary"
          data-testid="transfer-preview-button"
          onClick={() => void handlePreview()}
          disabled={busy !== null || targetDir.trim().length === 0}
        >
          {busy === 'preview' && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('files.dialog.preview')}
        </Button>
        <Button
          data-testid="transfer-confirm-button"
          onClick={() => void handleConfirm()}
          disabled={busy !== null || !hasPlanned}
        >
          {busy === 'execute' ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : mode === 'move' ? (
            <ArrowRightLeft aria-hidden="true" />
          ) : (
            <Copy aria-hidden="true" />
          )}
          {busy === 'execute' ? t('files.dialog.working') : confirmLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
