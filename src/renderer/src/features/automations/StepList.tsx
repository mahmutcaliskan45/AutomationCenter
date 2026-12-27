import type { AutomationStep } from '../../../../shared/schemas/automation'
import { Button } from '@renderer/components/ui/button'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { StepCard } from './StepCard'

interface Props {
  steps: AutomationStep[]
  statuses: Record<number, 'pending' | 'running' | 'success' | 'failed' | 'skipped'>
  onEdit: (index: number) => void
  onDelete: (index: number) => void
  onMove: (index: number, direction: -1 | 1) => void
  onAdd: () => void
}

export function StepList({
  steps,
  statuses,
  onEdit,
  onDelete,
  onMove,
  onAdd
}: Props): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">{t('automations.stepsList.title')}</h2>
        <Button type="button" variant="outline" onClick={onAdd}>
          {t('automations.stepsList.add')}
        </Button>
      </div>
      {steps.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('automations.stepsList.empty')}</p>
      ) : (
        steps.map((step, index) => (
          <StepCard
            key={step.id || index}
            step={step}
            index={index}
            total={steps.length}
            status={statuses[index]}
            onEdit={() => onEdit(index)}
            onDelete={() => onDelete(index)}
            onMove={(direction) => onMove(index, direction)}
          />
        ))
      )}
    </div>
  )
}
