import { useState } from 'react'
import { CircleAlert, Loader2, PencilLine } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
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
import { useTranslation } from '@renderer/hooks/useTranslation'
import type {
  DryRunResult,
  FileEntry,
  FileOperationReport,
  RenamePattern
} from '../../../../shared/types/api'
import { PreviewView } from './PreviewView'
import { errorText } from './fileFormat'

interface RenameDialogProps {
  sources: FileEntry[]
  onOpenChange: (open: boolean) => void
  onCompleted: (report: FileOperationReport) => void
}

type BusyKind = 'preview' | 'execute' | null

export function RenameDialog({
  sources,
  onOpenChange,
  onCompleted
}: RenameDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const [pattern, setPattern] = useState(() => t('files.rename.pattern.default'))
  const [counterStart, setCounterStart] = useState('1')
  const [counterPadding, setCounterPadding] = useState('3')
  const [preview, setPreview] = useState<DryRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<BusyKind>(null)

  const sourcePaths = sources.map((source) => source.path)
  const hasPlanned = preview !== null && preview.planned.length > 0

  function invalidatePreview(): void {
    setPreview(null)
    setError(null)
  }

  function readPattern(): RenamePattern | null {
    const trimmed = pattern.trim()
    if (!trimmed) {
      setError(t('files.rename.error.patternRequired'))
      return null
    }

    let start: number | undefined
    const startRaw = counterStart.trim()
    if (startRaw) {
      const parsed = Number(startRaw)
      if (!Number.isInteger(parsed) || parsed < 0) {
        setError(t('files.rename.error.startInvalid'))
        return null
      }
      start = parsed
    }

    let padding: number | undefined
    const paddingRaw = counterPadding.trim()
    if (paddingRaw) {
      const parsed = Number(paddingRaw)
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10) {
        setError(t('files.rename.error.paddingInvalid'))
        return null
      }
      padding = parsed
    }

    return { pattern: trimmed, counterStart: start, counterPadding: padding }
  }

  async function handlePreview(): Promise<void> {
    const renamePattern = readPattern()
    if (!renamePattern) return
    setBusy('preview')
    setError(null)
    try {
      const result = await window.api.files.previewRename(sourcePaths, renamePattern)
      if (!result.ok) {
        setPreview(null)
        setError(result.error)
        return
      }
      setPreview(result.data)
    } catch (err) {
      setPreview(null)
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
    }
  }

  async function handleConfirm(): Promise<void> {
    if (!preview || preview.planned.length === 0) return
    const renamePattern = readPattern()
    if (!renamePattern) return
    setBusy('execute')
    setError(null)
    try {
      const result = await window.api.files.rename(sourcePaths, renamePattern)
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
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && busy === 'execute') return
        onOpenChange(next)
      }}
      className="max-w-3xl"
    >
      <DialogHeader
        onClose={() => {
          if (busy !== 'execute') onOpenChange(false)
        }}
        closeDisabled={busy === 'execute'}
      >
        <DialogTitle>{t('files.actions.rename')}</DialogTitle>
        <DialogDescription>
          {t('files.rename.description', { count: sources.length })}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-4">
        {error && (
          <Alert variant="destructive" data-testid="rename-error">
            <CircleAlert aria-hidden="true" />
            <AlertTitle>{t('files.dialog.errorTitle')}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rename-pattern" className="text-xs font-medium text-muted-foreground">
            {t('files.rename.pattern.label')}
          </label>
          <Input
            id="rename-pattern"
            data-testid="rename-pattern-input"
            placeholder={t('files.rename.pattern.default')}
            value={pattern}
            onChange={(event) => {
              setPattern(event.target.value)
              invalidatePreview()
            }}
            disabled={busy !== null}
            className="font-mono text-xs"
          />
          <p className="text-xs text-muted-foreground">
            <code className="rounded bg-muted px-1 py-0.5">{'{n}'}</code>{' '}
            {t('files.rename.pattern.help')}{' '}
            {t('files.rename.pattern.example', { token: '{n}' })}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rename-start" className="text-xs font-medium text-muted-foreground">
              {t('files.rename.start.label')}
            </label>
            <Input
              id="rename-start"
              data-testid="rename-start-input"
              type="number"
              min={0}
              step={1}
              value={counterStart}
              onChange={(event) => {
                setCounterStart(event.target.value)
                invalidatePreview()
              }}
              disabled={busy !== null}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rename-padding" className="text-xs font-medium text-muted-foreground">
              {t('files.rename.padding.label')}
            </label>
            <Input
              id="rename-padding"
              data-testid="rename-padding-input"
              type="number"
              min={1}
              max={10}
              step={1}
              value={counterPadding}
              onChange={(event) => {
                setCounterPadding(event.target.value)
                invalidatePreview()
              }}
              disabled={busy !== null}
            />
          </div>
        </div>

        {busy === 'preview' && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('files.dialog.preparingPreview')}
          </div>
        )}
        {busy === 'execute' && (
          <div
            className="flex items-center gap-2 text-sm text-muted-foreground"
            data-testid="rename-busy"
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
          data-testid="rename-preview-button"
          onClick={() => void handlePreview()}
          disabled={busy !== null || sources.length === 0}
        >
          {busy === 'preview' && <Loader2 className="animate-spin" aria-hidden="true" />}
          {t('files.dialog.preview')}
        </Button>
        <Button
          data-testid="rename-confirm-button"
          onClick={() => void handleConfirm()}
          disabled={busy !== null || !hasPlanned}
        >
          {busy === 'execute' ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <PencilLine aria-hidden="true" />
          )}
          {busy === 'execute' ? t('files.dialog.working') : t('files.rename.confirm')}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}
