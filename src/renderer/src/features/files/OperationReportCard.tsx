import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@renderer/components/ui/card'
import type { FileOperationReport } from '../../../../shared/types/api'
import { formatDuration } from './fileFormat'

const MAX_PROBLEMS = 20

interface OperationReportCardProps {
  report: FileOperationReport
  onDismiss: () => void
}

function Stat({ label, value }: { label: string; value: string | number }): React.JSX.Element {
  return (
    <div className="rounded-md border border-border/60 bg-muted/20 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
    </div>
  )
}

export function OperationReportCard({
  report,
  onDismiss
}: OperationReportCardProps): React.JSX.Element {
  const problems = report.operations.filter((operation) => operation.status !== 'success')
  const shownProblems = problems.slice(0, MAX_PROBLEMS)
  const hiddenProblems = problems.length - shownProblems.length

  return (
    <Card data-testid="report-summary">
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0 p-4 pb-2">
        <div className="space-y-1">
          <CardTitle className="text-sm">Son işlem raporu</CardTitle>
          <CardDescription className="text-xs">
            {formatDuration(report.durationMs)} sürdü
          </CardDescription>
        </div>
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Temizle
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 p-4 pt-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="Toplam" value={report.total} />
          <Stat label="Başarılı" value={report.succeeded} />
          <Stat label="Başarısız" value={report.failed} />
          <Stat label="Atlanan" value={report.skipped} />
          <Stat label="Süre" value={formatDuration(report.durationMs)} />
        </div>

        {shownProblems.length > 0 && (
          <ul className="flex flex-col gap-1.5" data-testid="report-problems">
            {shownProblems.map((operation, index) => (
              <li
                key={`${operation.sourcePath}-${index}`}
                className="flex flex-col gap-0.5 rounded-md border border-border/60 px-3 py-1.5 text-xs"
              >
                <span className="flex items-center gap-2">
                  <Badge variant={operation.status === 'failed' ? 'destructive' : 'warning'}>
                    {operation.status === 'failed' ? 'Başarısız' : 'Atlandı'}
                  </Badge>
                  <span className="min-w-0 break-all" title={operation.sourcePath}>
                    {operation.sourcePath}
                  </span>
                </span>
                {operation.message && (
                  <span className="text-muted-foreground">{operation.message}</span>
                )}
              </li>
            ))}
            {hiddenProblems > 0 && (
              <li className="text-xs text-muted-foreground">… ve {hiddenProblems} öğe daha</li>
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
