import { AlertTriangle, ArrowRightLeft, CircleAlert } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
import { Badge } from '@renderer/components/ui/badge'
import type { DryRunResult, PlannedOperation } from '../../../../shared/types/api'
import { baseName } from './fileFormat'

const DEFAULT_LIMIT = 50

const OP_LABELS: Record<PlannedOperation['opType'], string> = {
  move: 'Taşı',
  copy: 'Kopyala',
  rename: 'Yeniden Adlandır'
}

interface PreviewViewProps {
  preview: DryRunResult
  limit?: number
}

export function PreviewView({
  preview,
  limit = DEFAULT_LIMIT
}: PreviewViewProps): React.JSX.Element {
  const shownPlanned = preview.planned.slice(0, limit)
  const hiddenPlanned = preview.planned.length - shownPlanned.length
  const shownSkipped = preview.skipped.slice(0, limit)
  const hiddenSkipped = preview.skipped.length - shownSkipped.length

  return (
    <div className="flex flex-col gap-3" data-testid="preview-view">
      {preview.warnings.length > 0 && (
        <Alert variant="warning" data-testid="preview-warnings">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle>Uyarılar</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              {preview.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2" data-testid="preview-summary">
        <Badge variant="success" data-testid="preview-planned-count">
          {preview.planned.length} planlandı
        </Badge>
        <Badge
          variant={preview.skipped.length > 0 ? 'warning' : 'secondary'}
          data-testid="preview-skipped-count"
        >
          {preview.skipped.length} atlanacak
        </Badge>
      </div>

      {preview.planned.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-xs font-medium text-muted-foreground">Planlanan işlemler</h3>
          <ul className="flex flex-col gap-1.5" data-testid="preview-planned-list">
            {shownPlanned.map((op) => (
              <li
                key={`${op.opType}:${op.sourcePath}`}
                data-testid="preview-planned-item"
                className="rounded-md border border-border/70 bg-muted/30 px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant={op.opType === 'rename' ? 'secondary' : 'default'}>
                    {OP_LABELS[op.opType]}
                  </Badge>
                  <span className="font-medium" title={op.sourcePath}>
                    {baseName(op.sourcePath)}
                  </span>
                  {op.reason && <span className="text-muted-foreground">· {op.reason}</span>}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-all" title={op.targetPath}>
                    {op.targetPath}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {hiddenPlanned > 0 && (
            <p className="text-xs text-muted-foreground">… ve {hiddenPlanned} işlem daha</p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="preview-empty">
          Onaylanacak işlem yok.
        </p>
      )}

      {preview.skipped.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-xs font-medium text-muted-foreground">
            Atlanacaklar ({preview.skipped.length})
          </h3>
          <ul className="flex flex-col gap-1.5" data-testid="preview-skipped-list">
            {shownSkipped.map((skip) => (
              <li
                key={`skip:${skip.sourcePath}`}
                data-testid="preview-skipped-item"
                className="flex flex-col gap-0.5 rounded-md border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-1.5 font-medium">
                  <CircleAlert className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="min-w-0 break-all" title={skip.sourcePath}>
                    {baseName(skip.sourcePath)}
                  </span>
                </span>
                <span className="pl-5 text-amber-200/90">{skip.reason}</span>
              </li>
            ))}
          </ul>
          {hiddenSkipped > 0 && (
            <p className="text-xs text-muted-foreground">… ve {hiddenSkipped} öğe daha</p>
          )}
        </div>
      )}
    </div>
  )
}
