import { useMemo, useState } from 'react'
import { Copy, Files, HardDrive } from 'lucide-react'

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
import { useTranslation } from '@renderer/hooks/useTranslation'
import type { DuplicateGroup } from '../../../../shared/types/api'
import { formatBytes } from './fileFormat'

interface DuplicateResultsDialogProps {
  groups: DuplicateGroup[]
  onOpenChange: (open: boolean) => void
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toLocaleString('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })} MB`
}

export function DuplicateResultsDialog({
  groups,
  onOpenChange
}: DuplicateResultsDialogProps): React.JSX.Element {
  const { t } = useTranslation()
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(
    () => new Set(groups.flatMap((group) => group.files.slice(1).map((file) => file.path)))
  )
  const [copyMessage, setCopyMessage] = useState('')
  const potentialSavings = useMemo(
    () =>
      groups.reduce((total, group) => {
        const selectedInGroup = group.files.filter((file) => selectedPaths.has(file.path)).length
        return total + Math.min(selectedInGroup, Math.max(group.files.length - 1, 0)) * group.size
      }, 0),
    [groups, selectedPaths]
  )

  function toggle(path: string): void {
    setSelectedPaths((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  async function copyReport(): Promise<void> {
    const lines = [
      t('files.duplicates.report.header', { count: groups.length }),
      t('files.duplicates.report.savings', { size: formatMegabytes(potentialSavings) }),
      ''
    ]
    groups.forEach((group, index) => {
      lines.push(
        t('files.duplicates.report.group', {
          index: index + 1,
          size: formatBytes(group.size),
          hash: group.hash
        })
      )
      group.files.forEach((file) => {
        const marker = selectedPaths.has(file.path)
          ? t('files.duplicates.report.selected')
          : t('files.duplicates.report.reference')
        lines.push(`  ${marker} ${file.path}`)
      })
      lines.push('')
    })

    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopyMessage(t('files.duplicates.copy.done'))
    } catch {
      setCopyMessage(t('files.duplicates.copy.failed'))
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogHeader onClose={() => onOpenChange(false)}>
        <DialogTitle className="flex items-center gap-2">
          <Files className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {t('files.duplicates.title')}
        </DialogTitle>
        <DialogDescription>{t('files.duplicates.description')}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <HardDrive className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div>
            <div className="text-xs text-muted-foreground">
              {t('files.duplicates.savings.label')}
            </div>
            <div className="text-lg font-semibold tabular-nums" data-testid="duplicate-savings">
              {t('files.duplicates.savings.value', {
                size: formatMegabytes(potentialSavings)
              })}
            </div>
          </div>
          <span className="ml-auto text-xs text-muted-foreground">
            {t('files.duplicates.groupCount', { count: groups.length })}
          </span>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t('files.duplicates.empty')}
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group, groupIndex) => (
              <section
                key={`${group.hash}-${group.size}`}
                className="rounded-lg border border-border"
                data-testid="duplicate-group"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">
                      {t('files.duplicates.group', { index: groupIndex + 1 })}
                    </div>
                    <div
                      className="truncate font-mono text-[11px] text-muted-foreground"
                      title={group.hash}
                    >
                      SHA-256 {group.hash.slice(0, 16)}…
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs text-muted-foreground">
                    {t('files.duplicates.groupMeta', {
                      size: formatBytes(group.size),
                      count: group.files.length
                    })}
                  </div>
                </div>
                <ul className="divide-y divide-border/60">
                  {group.files.map((file, fileIndex) => {
                    const checked = selectedPaths.has(file.path)
                    return (
                      <li key={file.path} className="flex items-start gap-3 px-3 py-2.5">
                        <Checkbox
                          aria-label={t('files.duplicates.selectAria', { path: file.path })}
                          checked={checked}
                          onChange={() => toggle(file.path)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="break-all text-xs">{file.path}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {fileIndex === 0
                              ? t('files.duplicates.reference')
                              : t('files.duplicates.duplicate')}
                            {checked ? t('files.duplicates.included') : ''}
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                          {formatBytes(file.size)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        {copyMessage && (
          <p role="status" className="text-xs text-muted-foreground">
            {copyMessage}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={() => void copyReport()}>
          <Copy aria-hidden="true" />
          {t('files.duplicates.copyReport')}
        </Button>
        <Button onClick={() => onOpenChange(false)}>{t('files.duplicates.close')}</Button>
      </DialogFooter>
    </Dialog>
  )
}
