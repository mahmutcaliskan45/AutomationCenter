import { Dialog, DialogBody, DialogHeader, DialogTitle } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import type { AutomationStep, StepType } from '../../../../shared/schemas/automation'
import { defaultStep } from '../../../../shared/automationStepDefaults'
import { useTranslation, type TranslateFn } from '@renderer/hooks/useTranslation'
import { STEP_CATEGORIES, STEP_META, STEP_TYPES, type StepCategory } from './stepMeta'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (step: AutomationStep) => void
}

const CATEGORY_KEYS = {
  files: 'automations.addStep.categories.files',
  pdf: 'automations.addStep.categories.pdf',
  apps: 'automations.addStep.categories.apps',
  flow: 'automations.addStep.categories.flow'
} as const satisfies Record<StepCategory, Parameters<TranslateFn>[0]>

function defaults(type: StepType, t: TranslateFn): AutomationStep {
  const id = `${type}-${crypto.randomUUID().slice(0, 8)}`
  return defaultStep(type, id, t)
}

export function AddStepDialog({ open, onOpenChange, onAdd }: Props): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader onClose={() => onOpenChange(false)}>
        <DialogTitle>{t('automations.addStep.title')}</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-5">
        {STEP_CATEGORIES.map((category) => (
          <section key={category} className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground">
              {t(CATEGORY_KEYS[category])}
            </h3>
            <div className="grid gap-2 md:grid-cols-2">
              {STEP_TYPES.filter((type) => STEP_META[type].category === category).map((type) => {
                const meta = STEP_META[type]
                const Icon = meta.icon
                return (
                  <Button
                    key={type}
                    type="button"
                    variant="outline"
                    className="h-auto justify-start gap-3 py-3"
                    onClick={() => {
                      onAdd(defaults(type, t))
                      onOpenChange(false)
                    }}
                  >
                    <Icon />
                    <span>{t(meta.labelKey)}</span>
                  </Button>
                )
              })}
            </div>
          </section>
        ))}
      </DialogBody>
    </Dialog>
  )
}
