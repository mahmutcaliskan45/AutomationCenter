import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, Folder } from 'lucide-react'

import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@renderer/components/ui/table'
import { useTranslation } from '@renderer/hooks/useTranslation'
import type { FileEntry } from '../../../../shared/types/api'
import { extLabel, formatBytes, formatDate } from './fileFormat'

const PAGE_SIZE = 100

interface FileTableProps {
  entries: FileEntry[]
  selected: Set<string>
  scanned: boolean
  onToggle: (path: string) => void
  onToggleMany: (paths: string[], value: boolean) => void
  onClearSelection: () => void
}

export function FileTable({
  entries,
  selected,
  scanned,
  onToggle,
  onToggleMany,
  onClearSelection
}: FileTableProps): React.JSX.Element {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const selectPageRef = useRef<HTMLInputElement>(null)

  const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const pageEntries = entries.slice(startIndex, startIndex + PAGE_SIZE)
  const endIndex = startIndex + pageEntries.length

  const allOnPageSelected =
    pageEntries.length > 0 && pageEntries.every((entry) => selected.has(entry.path))
  const someOnPageSelected = pageEntries.some((entry) => selected.has(entry.path))

  useEffect(() => {
    if (selectPageRef.current) {
      selectPageRef.current.indeterminate = someOnPageSelected && !allOnPageSelected
    }
  }, [someOnPageSelected, allOnPageSelected])

  return (
    <div className="flex min-w-0 flex-col" data-testid="file-table">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span data-testid="entry-count">
            {t('files.table.entryCount', { count: entries.length })}
          </span>
          {selected.size > 0 && (
            <Badge variant="secondary" data-testid="selected-count">
              {t('files.table.selectedCount', { count: selected.size })}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            data-testid="select-all-button"
            onClick={() =>
              onToggleMany(
                entries.map((entry) => entry.path),
                true
              )
            }
            disabled={entries.length === 0}
          >
            {t('files.table.selectAll')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            data-testid="clear-selection-button"
            onClick={onClearSelection}
            disabled={selected.size === 0}
          >
            {t('files.table.clearSelection')}
          </Button>
        </div>
      </div>

      <Table data-testid="entries-table">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-8 pr-0">
              <Checkbox
                ref={selectPageRef}
                data-testid="select-page-checkbox"
                aria-label={t('files.table.selectPageAria')}
                checked={allOnPageSelected}
                onChange={() =>
                  onToggleMany(
                    pageEntries.map((entry) => entry.path),
                    !allOnPageSelected
                  )
                }
                disabled={pageEntries.length === 0}
              />
            </TableHead>
            <TableHead>{t('files.table.header.name')}</TableHead>
            <TableHead className="w-[88px]">{t('files.table.header.type')}</TableHead>
            <TableHead className="w-[88px] text-right">{t('files.table.header.size')}</TableHead>
            <TableHead className="w-[132px]">{t('files.table.header.modified')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageEntries.length === 0 && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                {!scanned
                  ? t('files.table.empty.notScanned')
                  : entries.length === 0
                    ? t('files.table.empty.noMatch')
                    : t('files.table.empty.noItemsOnPage')}
              </TableCell>
            </TableRow>
          )}
          {pageEntries.map((entry) => {
            const isSelected = selected.has(entry.path)
            return (
              <TableRow
                key={entry.path}
                data-testid="file-row"
                data-path={entry.path}
                data-state={isSelected ? 'selected' : 'unselected'}
                className="cursor-pointer"
                onClick={() => onToggle(entry.path)}
              >
                <TableCell className="pr-0" onClick={(event) => event.stopPropagation()}>
                  <Checkbox
                    data-testid="file-checkbox"
                    data-path={entry.path}
                    aria-label={t('files.table.selectItemAria', { name: entry.name })}
                    checked={isSelected}
                    onChange={() => onToggle(entry.path)}
                  />
                </TableCell>
                <TableCell className="max-w-0">
                  <div className="flex items-center gap-2" title={entry.path}>
                    {entry.isDirectory ? (
                      <Folder className="h-4 w-4 shrink-0 text-amber-400/80" aria-hidden="true" />
                    ) : (
                      <FileText
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate font-medium">{entry.name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  {entry.isDirectory ? (
                    <Badge variant="secondary">{t('files.table.kind.folder')}</Badge>
                  ) : (
                    <Badge variant="outline">
                      {entry.ext ? extLabel(entry.ext) : t('files.table.kind.file')}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                  {entry.isDirectory ? '—' : formatBytes(entry.size)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  {formatDate(entry.modifiedAt)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      {entries.length > 0 && (
        <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
          <span data-testid="pagination-info">
            {startIndex + 1}–{endIndex} / {entries.length}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              data-testid="page-prev"
              onClick={() => setPage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
            >
              <ChevronLeft aria-hidden="true" />
              {t('files.table.pagination.prev')}
            </Button>
            <span className="px-1 tabular-nums">
              {safePage} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              data-testid="page-next"
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
            >
              {t('files.table.pagination.next')}
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
