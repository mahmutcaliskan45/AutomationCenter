import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react'
import type { AutomationStep } from '../../../../shared/schemas/automation'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'
import { useTranslation } from '@renderer/hooks/useTranslation'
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
  const { t } = useTranslation()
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
            <CardTitle className="truncate text-sm">{t(meta.labelKey)}</CardTitle>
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
            {Boolean(step.condition) && (
              <Badge variant="outline">{t('automations.stepCard.conditional')}</Badge>
            )}
            <Badge variant="outline">
              {step.onError === 'skip'
                ? t('automations.step.onError.skip')
                : t('automations.step.onError.stop')}
            </Badge>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onMove(-1)}
              disabled={index === 0}
              aria-label={t('automations.step.moveUp')}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onMove(1)}
              disabled={index === total - 1}
              aria-label={t('automations.step.moveDown')}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={onEdit}
              aria-label={t('automations.step.edit')}
            >
              <Pencil />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={onDelete}
              aria-label={t('automations.step.delete')}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pb-4 text-sm text-muted-foreground">
        <p className="truncate">{getStepSummary(step, t)}</p>
      </CardContent>
    </Card>
  )
}
