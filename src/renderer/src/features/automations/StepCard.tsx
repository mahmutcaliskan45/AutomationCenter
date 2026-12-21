import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react'
import type { AutomationStep } from '../../../../shared/schemas/automation'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'
import { STEP_META, getStepSummary } from './stepMeta'

interface Props {
  step: AutomationStep
  index: number
  total: number
  status?: 'pending' | 'running' | 'success' | 'failed' | 'skipped'
  onEdit: () => void
  onDelete: () => void
  onMove: (direction: -1 | 1) => void
}

export function StepCard({
  step,
  index,
  total,
  status,
  onEdit,
  onDelete,
  onMove
}: Props): React.JSX.Element {
  const meta = STEP_META[step.type]
  const Icon = meta.icon
  return (
    <Card className="border-border/80">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">
              {index + 1}
            </span>
            <Icon className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="truncate text-sm">{meta.label}</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            {status && (
              <Badge
                variant={
                  status === 'failed'
                    ? 'destructive'
                    : status === 'success'
                      ? 'secondary'
                      : 'outline'
                }
              >
                {status}
              </Badge>
            )}
            {Boolean(step.condition) && <Badge variant="outline">Koşullu</Badge>}
            <Badge variant="outline">{step.onError === 'skip' ? 'Atla' : 'Durdur'}</Badge>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onMove(-1)}
              disabled={index === 0}
              aria-label="Yukarı"
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onMove(1)}
              disabled={index === total - 1}
              aria-label="Aşağı"
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={onEdit}
              aria-label="Adımı düzenle"
            >
              <Pencil />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={onDelete}
              aria-label="Adımı sil"
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pb-4 text-sm text-muted-foreground">
        <p className="truncate">{getStepSummary(step)}</p>
      </CardContent>
    </Card>
  )
}
