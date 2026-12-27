import { BarChart3, FolderSearch, HardDrive } from 'lucide-react'

import { Badge } from '@renderer/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { useTranslation } from '@renderer/hooks/useTranslation'
import type { DeepAnalysis } from '../../../../shared/types/api'
import { baseName, formatBytes } from './fileFormat'

interface DeepAnalysisCardProps {
  analysis: DeepAnalysis
}

function Summary({
  label,
  value,
  detail
}: {
  label: string
  value: string
  detail?: string
}): React.JSX.Element {
  return (
    <div className="min-w-0 rounded-md border border-border/60 bg-muted/20 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="truncate text-sm font-semibold tabular-nums" title={value}>
        {value}
      </div>
      {detail && (
        <div className="truncate text-[10px] text-muted-foreground" title={detail}>
          {detail}
        </div>
      )}
    </div>
  )
}

export function DeepAnalysisCard({ analysis }: DeepAnalysisCardProps): React.JSX.Element {
  const { t } = useTranslation()
  const extensions = Object.entries(analysis.byExtension).sort((a, b) => b[1].size - a[1].size)
  const maxHistogramCount = Math.max(1, ...analysis.sizeHistogram.map((item) => item.count))

  return (
    <Card data-testid="deep-analysis-card">
      <CardHeader className="p-4 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <FolderSearch className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {t('files.deepAnalysis.title')}
        </CardTitle>
        <CardDescription className="text-xs">{t('files.deepAnalysis.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-4 pt-2">
        <div className="grid grid-cols-2 gap-2">
          <Summary label={t('files.deepAnalysis.totalSize')} value={formatBytes(analysis.totalSize)} />
          <Summary
            label={t('files.deepAnalysis.fileCount')}
            value={String(analysis.fileCount)}
          />
          <Summary
            label={t('files.deepAnalysis.folderCount')}
            value={String(analysis.dirCount)}
          />
          <Summary
            label={t('files.deepAnalysis.deepestFolder')}
            value={baseName(analysis.deepestPath.path)}
            detail={t('files.deepAnalysis.depthMeta', {
              depth: analysis.deepestPath.depth,
              path: analysis.deepestPath.path
            })}
          />
        </div>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold">{t('files.deepAnalysis.extensions.title')}</h3>
          {extensions.length > 0 ? (
            <div className="max-h-48 overflow-auto rounded-md border border-border/60">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-card text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">
                      {t('files.deepAnalysis.extensions.extension')}
                    </th>
                    <th className="px-2 py-1.5 text-right font-medium">
                      {t('files.deepAnalysis.extensions.files')}
                    </th>
                    <th className="px-2 py-1.5 text-right font-medium">
                      {t('files.deepAnalysis.extensions.size')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {extensions.map(([ext, value]) => (
                    <tr key={ext || 'uzantisiz'} className="border-t border-border/50">
                      <td className="px-2 py-1.5">
                        <Badge variant="outline">
                          {ext ? ext.toUpperCase() : t('files.analysis.noExtension')}
                        </Badge>
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{value.count}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-muted-foreground">
                        {formatBytes(value.size)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('files.analysis.empty')}</p>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold">
            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />{' '}
            {t('files.deepAnalysis.largest.title')}
          </h3>
          {analysis.largestFiles.length > 0 ? (
            <ol className="max-h-48 space-y-1 overflow-auto">
              {analysis.largestFiles.map((file, index) => (
                <li key={file.path} className="flex items-start gap-2 text-xs">
                  <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">
                    {index + 1}.
                  </span>
                  <span className="min-w-0 flex-1 break-all" title={file.path}>
                    {file.path}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatBytes(file.size)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">{t('files.analysis.empty')}</p>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold">
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />{' '}
            {t('files.deepAnalysis.histogram.title')}
          </h3>
          <ul className="space-y-1.5" data-testid="size-histogram">
            {analysis.sizeHistogram.map((item) => (
              <li
                key={item.bucket}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-[11px]"
              >
                <span className="text-muted-foreground">{item.bucket}</span>
                <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${(item.count / maxHistogramCount) * 100}%` }}
                  />
                </div>
                <span className="text-right tabular-nums">{item.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold">{t('files.deepAnalysis.emptyDirs.title')}</h3>
          {analysis.emptyDirs.length > 0 ? (
            <ul className="max-h-32 space-y-1 overflow-auto rounded-md border border-border/60 p-2 text-[11px]">
              {analysis.emptyDirs.map((path) => (
                <li key={path} className="break-all">
                  {path}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              {t('files.deepAnalysis.emptyDirs.none')}
            </p>
          )}
        </section>
      </CardContent>
    </Card>
  )
}
