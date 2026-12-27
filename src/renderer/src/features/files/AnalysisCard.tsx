import { HardDrive } from 'lucide-react'

import { Badge } from '@renderer/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import { useTranslation } from '@renderer/hooks/useTranslation'
import type { FolderAnalysis } from '../../../../shared/types/api'
import { formatBytes } from './fileFormat'

interface AnalysisCardProps {
  analysis: FolderAnalysis
}

function Stat({ label, value }: { label: string; value: string | number }): React.JSX.Element {
  return (
    <div className="rounded-md border border-border/60 bg-muted/20 px-2 py-1.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="truncate text-sm font-semibold tabular-nums">{value}</div>
    </div>
  )
}

export function AnalysisCard({ analysis }: AnalysisCardProps): React.JSX.Element {
  const { t } = useTranslation()
  const extensions = Object.entries(analysis.byExtension)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 8)

  return (
    <Card data-testid="analysis-card">
      <CardHeader className="p-4 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <HardDrive className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          {t('files.analysis.title')}
        </CardTitle>
        <CardDescription className="text-xs">{t('files.analysis.description')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 p-4 pt-2">
        <div className="grid grid-cols-3 gap-2">
          <Stat label={t('files.analysis.size')} value={formatBytes(analysis.totalSize)} />
          <Stat label={t('files.analysis.files')} value={analysis.fileCount} />
          <Stat label={t('files.analysis.folders')} value={analysis.dirCount} />
        </div>

        {extensions.length > 0 ? (
          <ul className="flex flex-col gap-1.5" data-testid="analysis-extensions">
            {extensions.map(([ext, summary]) => (
              <li
                key={ext || 'uzantisiz'}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <Badge variant="outline">
                  {ext ? ext.toUpperCase() : t('files.analysis.noExtension')}
                </Badge>
                <span className="text-muted-foreground tabular-nums">
                  {t('files.analysis.fileSummary', {
                    count: summary.count,
                    size: formatBytes(summary.size)
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t('files.analysis.empty')}</p>
        )}
      </CardContent>
    </Card>
  )
}
