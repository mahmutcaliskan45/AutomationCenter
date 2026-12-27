import { useEffect, useState } from 'react'
import {
  ArrowRightLeft,
  BarChart3,
  CircleAlert,
  Copy,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Files,
  Loader2,
  PencilLine,
  Search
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
import { Checkbox } from '@renderer/components/ui/checkbox'
import { Input } from '@renderer/components/ui/input'
import { Toast, type ToastKind } from '@renderer/components/ui/toast'
import { useTranslation } from '@renderer/hooks/useTranslation'
import type {
  DeepAnalysis,
  DuplicateGroup,
  FileEntry,
  FileOperationReport,
  FolderAnalysis,
  FilesProgress
} from '../../../../shared/types/api'
import { AnalysisCard } from './AnalysisCard'
import { DeepAnalysisCard } from './DeepAnalysisCard'
import { DuplicateResultsDialog } from './DuplicateResultsDialog'
import { FileFilterBar } from './FileFilterBar'
import { FileTable } from './FileTable'
import { OperationReportCard } from './OperationReportCard'
import { RenameDialog } from './RenameDialog'
import { TransferDialog } from './TransferDialog'
import {
  EMPTY_FILTERS,
  baseName,
  buildFileFilter,
  errorText,
  validateFilterForm,
  type FilterFormValues
} from './fileFormat'

type BusyKind = 'scan' | 'pick' | 'create' | 'analyze' | 'duplicates' | 'deepAnalyze' | null
type DialogKind = 'move' | 'copy' | 'rename' | null

export function FilesPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [currentDir, setCurrentDir] = useState('')
  const [recursive, setRecursive] = useState(true)
  const [filterValues, setFilterValues] = useState<FilterFormValues>(EMPTY_FILTERS)
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [scanned, setScanned] = useState(false)
  const [scanVersion, setScanVersion] = useState(0)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<BusyKind>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ kind: ToastKind; message: string } | null>(null)
  const [report, setReport] = useState<FileOperationReport | null>(null)
  const [analysis, setAnalysis] = useState<FolderAnalysis | null>(null)
  const [deepAnalysis, setDeepAnalysis] = useState<DeepAnalysis | null>(null)
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[] | null>(null)
  const [progress, setProgress] = useState<{
    kind: 'duplicates' | 'deepAnalyze'
    data: FilesProgress
  } | null>(null)
  const [dialog, setDialog] = useState<DialogKind>(null)
  const [newFolderName, setNewFolderName] = useState('')

  const selectedEntries = entries.filter((entry) => selected.has(entry.path))
  const hasSelection = selectedEntries.length > 0

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const stopDuplicates = window.api.files.onDuplicatesProgress((data) =>
      setProgress({ kind: 'duplicates', data })
    )
    const stopDeepAnalysis = window.api.files.onDeepAnalyzeProgress((data) =>
      setProgress({ kind: 'deepAnalyze', data })
    )
    return () => {
      stopDuplicates()
      stopDeepAnalysis()
    }
  }, [])

  function showToast(kind: ToastKind, message: string): void {
    setToast({ kind, message })
  }

  function toggleOne(path: string): void {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  function toggleMany(paths: string[], value: boolean): void {
    setSelected((previous) => {
      const next = new Set(previous)
      for (const path of paths) {
        if (value) next.add(path)
        else next.delete(path)
      }
      return next
    })
  }

  function clearSelection(): void {
    setSelected(new Set())
  }

  async function runScan(dirArg?: string, silent = false): Promise<boolean> {
    const dir = (dirArg ?? currentDir).trim()
    if (!dir) {
      setError(t('files.page.error.noDir'))
      return false
    }
    const filterError = validateFilterForm(filterValues, t)
    if (filterError) {
      setError(filterError)
      return false
    }

    setError(null)
    if (!silent) setBusy('scan')
    try {
      const result = await window.api.files.scan(dir, {
        recursive,
        filter: buildFileFilter(filterValues)
      })
      if (!result.ok) {
        setError(result.error)
        return false
      }
      setEntries(result.data)
      setScanned(true)
      setScanVersion((version) => version + 1)
      setSelected(new Set())
      setAnalysis(null)
      setDeepAnalysis(null)
      setDuplicateGroups(null)
      return true
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
      return false
    } finally {
      if (!silent) setBusy(null)
    }
  }

  async function handlePickFolder(): Promise<void> {
    setError(null)
    setBusy('pick')
    try {
      const result = await window.api.files.pickFolder()
      if (!result.ok) {
        setError(result.error)
        return
      }
      if (!result.data) return
      setCurrentDir(result.data)
      setBusy(null)
      await runScan(result.data)
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
    }
  }

  async function handleCreateFolder(): Promise<void> {
    const dir = currentDir.trim()
    const name = newFolderName.trim()
    if (!dir) {
      setError(t('files.page.error.scanFirst'))
      return
    }
    if (!name) {
      setError(t('files.page.error.folderNameRequired'))
      return
    }

    setError(null)
    setBusy('create')
    try {
      const result = await window.api.files.createFolder(dir, name)
      if (!result.ok) {
        setError(result.error)
        showToast('error', result.error)
        return
      }
      setNewFolderName('')
      showToast(
        'success',
        t('files.page.toast.folderCreated', { name: baseName(result.data.path) })
      )
      await runScan(undefined, true)
    } catch (err) {
      const message = errorText(err, t('files.error.unknown'))
      setError(message)
      showToast('error', message)
    } finally {
      setBusy(null)
    }
  }

  async function handleAnalyze(): Promise<void> {
    const dir = currentDir.trim()
    if (!dir) {
      setError(t('files.page.error.chooseDirFirst'))
      return
    }

    setError(null)
    setBusy('analyze')
    try {
      const result = await window.api.files.analyze(dir)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setAnalysis(result.data)
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
    }
  }

  async function handleFindDuplicates(): Promise<void> {
    const dir = currentDir.trim()
    if (!dir) {
      setError(t('files.page.error.chooseDirFirst'))
      return
    }

    setError(null)
    setBusy('duplicates')
    setProgress({ kind: 'duplicates', data: { processed: 0, total: 0 } })
    setDuplicateGroups(null)
    try {
      const result = await window.api.files.findDuplicates(dir, { recursive })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDuplicateGroups(result.data)
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }

  async function handleDeepAnalyze(): Promise<void> {
    const dir = currentDir.trim()
    if (!dir) {
      setError(t('files.page.error.chooseDirFirst'))
      return
    }

    setError(null)
    setBusy('deepAnalyze')
    setProgress({ kind: 'deepAnalyze', data: { processed: 0, total: 0 } })
    try {
      const result = await window.api.files.deepAnalyze(dir, { recursive, topN: 10 })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDeepAnalysis(result.data)
    } catch (err) {
      setError(errorText(err, t('files.error.unknown')))
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }

  function handleCompleted(operationReport: FileOperationReport): void {
    setReport(operationReport)
    const parts = [t('files.page.toast.part.succeeded', { count: operationReport.succeeded })]
    if (operationReport.failed > 0) {
      parts.push(t('files.page.toast.part.failed', { count: operationReport.failed }))
    }
    if (operationReport.skipped > 0) {
      parts.push(t('files.page.toast.part.skipped', { count: operationReport.skipped }))
    }
    const kind: ToastKind =
      operationReport.failed > 0 ? 'error' : operationReport.succeeded > 0 ? 'success' : 'info'
    showToast(kind, t('files.page.toast.completed', { summary: parts.join(', ') }))
    void runScan(undefined, true)
  }

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('files.page.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('files.page.description')}</p>
      </div>

      {progress && busy === progress.kind && (
        <div
          className="space-y-1"
          role="progressbar"
          aria-label={
            progress.kind === 'duplicates'
              ? t('files.page.progress.duplicates')
              : t('files.page.progress.deepAnalyze')
          }
          aria-valuemin={0}
          aria-valuemax={progress.data.total || undefined}
          aria-valuenow={progress.data.total > 0 ? progress.data.processed : undefined}
          data-testid="analysis-progress-bar"
        >
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full bg-primary transition-[width] ${progress.data.total === 0 ? 'w-1/3 animate-pulse' : ''}`}
              style={
                progress.data.total > 0
                  ? {
                      width: `${Math.min(100, (progress.data.processed / progress.data.total) * 100)}%`
                    }
                  : undefined
              }
            />
          </div>
          {progress.data.total > 0 && (
            <div className="text-right text-[10px] text-muted-foreground">
              {progress.data.processed.toLocaleString('tr-TR')} /{' '}
              {progress.data.total.toLocaleString('tr-TR')}
            </div>
          )}
        </div>
      )}

      {error && (
        <Alert variant="destructive" data-testid="error-alert">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{t('files.page.error.title')}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              data-testid="folder-path-input"
              aria-label={t('files.page.folderPath.label')}
              placeholder={t('files.page.folderPath.placeholder')}
              value={currentDir}
              onChange={(event) => setCurrentDir(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void runScan()
              }}
              disabled={busy !== null}
              className="flex-1 font-mono text-xs"
            />
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                data-testid="pick-folder-button"
                onClick={() => void handlePickFolder()}
                disabled={busy !== null}
              >
                {busy === 'pick' ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <FolderOpen aria-hidden="true" />
                )}
                {t('files.page.actions.pickFolder')}
              </Button>
              <Button
                data-testid="scan-button"
                onClick={() => void runScan()}
                disabled={busy !== null || currentDir.trim().length === 0}
              >
                {busy === 'scan' ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Search aria-hidden="true" />
                )}
                {t('files.page.actions.scan')}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                data-testid="recursive-checkbox"
                checked={recursive}
                onChange={(event) => setRecursive(event.target.checked)}
                disabled={busy !== null}
              />
              {t('files.page.includeSubfolders')}
            </label>
            {busy !== null && (
              <span
                data-testid="busy-indicator"
                className="flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {t('files.page.busy')}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <FileFilterBar
        values={filterValues}
        onChange={setFilterValues}
        onClear={() => setFilterValues(EMPTY_FILTERS)}
        disabled={busy !== null}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="min-w-0 self-start overflow-hidden">
          <FileTable
            key={scanVersion}
            entries={entries}
            selected={selected}
            scanned={scanned}
            onToggle={toggleOne}
            onToggleMany={toggleMany}
            onClearSelection={clearSelection}
          />
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm">{t('files.page.actions.title')}</CardTitle>
              <CardDescription className="text-xs" data-testid="selection-summary">
                {hasSelection
                  ? t('files.page.actions.selectedCount', { count: selectedEntries.length })
                  : t('files.page.actions.selectHint')}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 p-4 pt-2">
              <div className="flex flex-col gap-2">
                <Button
                  data-testid="open-move"
                  onClick={() => setDialog('move')}
                  disabled={!hasSelection || busy !== null}
                >
                  <ArrowRightLeft aria-hidden="true" />
                  {t('files.actions.move')}
                </Button>
                <Button
                  variant="secondary"
                  data-testid="open-copy"
                  onClick={() => setDialog('copy')}
                  disabled={!hasSelection || busy !== null}
                >
                  <Copy aria-hidden="true" />
                  {t('files.actions.copy')}
                </Button>
                <Button
                  variant="outline"
                  data-testid="open-rename"
                  onClick={() => setDialog('rename')}
                  disabled={!hasSelection || busy !== null}
                >
                  <PencilLine aria-hidden="true" />
                  {t('files.actions.rename')}
                </Button>
              </div>

              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <label
                  htmlFor="new-folder-name"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {t('files.page.newFolder.label')}
                </label>
                <Input
                  id="new-folder-name"
                  data-testid="new-folder-input"
                  placeholder={t('files.page.newFolder.placeholder')}
                  value={newFolderName}
                  onChange={(event) => setNewFolderName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void handleCreateFolder()
                  }}
                  disabled={busy !== null}
                />
                <Button
                  variant="outline"
                  data-testid="create-folder-button"
                  onClick={() => void handleCreateFolder()}
                  disabled={
                    busy !== null ||
                    currentDir.trim().length === 0 ||
                    newFolderName.trim().length === 0
                  }
                >
                  {busy === 'create' ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <FolderPlus aria-hidden="true" />
                  )}
                  {t('files.page.newFolder.create')}
                </Button>
              </div>

              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <Button
                  variant="outline"
                  className="w-full"
                  data-testid="analyze-button"
                  onClick={() => void handleAnalyze()}
                  disabled={busy !== null || currentDir.trim().length === 0}
                >
                  {busy === 'analyze' ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <BarChart3 aria-hidden="true" />
                  )}
                  {t('files.page.actions.analyze')}
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  data-testid="find-duplicates-button"
                  onClick={() => void handleFindDuplicates()}
                  disabled={busy !== null || currentDir.trim().length === 0}
                >
                  {busy === 'duplicates' ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Files aria-hidden="true" />
                  )}
                  {t('files.page.actions.findDuplicates')}
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  data-testid="deep-analyze-button"
                  onClick={() => void handleDeepAnalyze()}
                  disabled={busy !== null || currentDir.trim().length === 0}
                >
                  {busy === 'deepAnalyze' ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <FolderSearch aria-hidden="true" />
                  )}
                  {t('files.page.actions.deepAnalyze')}
                </Button>
              </div>
            </CardContent>
          </Card>

          {analysis && <AnalysisCard analysis={analysis} />}
          {deepAnalysis && <DeepAnalysisCard analysis={deepAnalysis} />}
        </div>
      </div>

      {report && <OperationReportCard report={report} onDismiss={() => setReport(null)} />}

      {dialog === 'move' && (
        <TransferDialog
          mode="move"
          sources={selectedEntries}
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          onCompleted={handleCompleted}
        />
      )}
      {dialog === 'copy' && (
        <TransferDialog
          mode="copy"
          sources={selectedEntries}
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          onCompleted={handleCompleted}
        />
      )}
      {dialog === 'rename' && (
        <RenameDialog
          sources={selectedEntries}
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          onCompleted={handleCompleted}
        />
      )}
      {duplicateGroups !== null && (
        <DuplicateResultsDialog
          groups={duplicateGroups}
          onOpenChange={(open) => {
            if (!open) setDuplicateGroups(null)
          }}
        />
      )}

      {toast && <Toast kind={toast.kind} message={toast.message} onClose={() => setToast(null)} />}
    </section>
  )
}
