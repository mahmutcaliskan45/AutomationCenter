import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { AutomationDefinition, AutomationStep } from '../../../../shared/schemas/automation'
import { automationDefinitionSchema } from '../../../../shared/schemas/automation'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { StepList } from './StepList'
import { AddStepDialog } from './AddStepDialog'
import {
  Dialog,
  DialogBody,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from '@renderer/components/ui/dialog'
import { StepForm } from './StepForm'

interface Props {
  value: AutomationDefinition
  onChange: (value: AutomationDefinition) => void
  onSave: () => void
  onPreview: () => void
  onRun: () => void
  onCancel: () => void
  busy: boolean
  activeRunId?: string
  dirty: boolean
  stepStatuses: Record<number, 'pending' | 'running' | 'success' | 'failed' | 'skipped'>
}

export function AutomationEditor({
  value,
  onChange,
  onSave,
  onPreview,
  onRun,
  onCancel,
  busy,
  activeRunId,
  dirty,
  stepStatuses
}: Props): React.JSX.Element {
  const { t } = useTranslation()
  const [addOpen, setAddOpen] = useState(false)
  const [editIndex, setEditIndex] = useState<number>()
  const [deleteIndex, setDeleteIndex] = useState<number>()
  const variableRows = useMemo(() => Object.entries(value.variables ?? {}), [value.variables])
  const validation = useMemo(() => automationDefinitionSchema.safeParse(value), [value])

  function updateDefinition(patch: Partial<AutomationDefinition>): void {
    onChange({ ...value, ...patch })
  }
  function setVariables(entries: Array<[string, string]>): void {
    updateDefinition({ variables: Object.fromEntries(entries) })
  }
  function moveStep(index: number, direction: -1 | 1): void {
    const next = index + direction
    if (next < 0 || next >= value.steps.length) return
    const steps = [...value.steps]
    ;[steps[index], steps[next]] = [steps[next], steps[index]]
    updateDefinition({ steps })
  }
  function deleteStep(index: number): void {
    updateDefinition({ steps: value.steps.filter((_, itemIndex) => itemIndex !== index) })
    setDeleteIndex(undefined)
  }
  function updateStep(index: number, step: AutomationStep): void {
    updateDefinition({
      steps: value.steps.map((item, itemIndex) => (itemIndex === index ? step : item))
    })
  }

  return (
    <div className="space-y-4">
      {dirty && (
        <div
          role="status"
          className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300"
        >
          {t('automations.editor.dirty')}
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('automations.editor.details.title')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                {t('automations.editor.name.label')}
              </label>
              <Input
                value={value.name}
                onChange={(event) => updateDefinition({ name: event.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                {t('automations.editor.description.label')}
              </label>
              <Input
                value={value.description ?? ''}
                onChange={(event) => updateDefinition({ description: event.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                {t('automations.editor.variables.title')}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setVariables([...variableRows, [`variable${variableRows.length + 1}`, '']])
                }
              >
                <Plus /> {t('automations.editor.variables.add')}
              </Button>
            </div>
            {variableRows.map(([key, variableValue], index) => (
              <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <Input
                  value={key}
                  onChange={(event) =>
                    setVariables(
                      variableRows.map((row, rowIndex) =>
                        rowIndex === index ? [event.target.value, row[1]] : row
                      )
                    )
                  }
                  placeholder={t('automations.editor.variables.keyPlaceholder')}
                />
                <Input
                  value={variableValue}
                  onChange={(event) =>
                    setVariables(
                      variableRows.map((row, rowIndex) =>
                        rowIndex === index ? [row[0], event.target.value] : row
                      )
                    )
                  }
                  placeholder={t('automations.editor.variables.valuePlaceholder')}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setVariables(variableRows.filter((_, rowIndex) => rowIndex !== index))
                  }
                  aria-label={t('automations.editor.variables.removeAria')}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              {t('automations.editor.variables.hints')}
            </p>
          </div>
          {!validation.success && (
            <p role="alert" className="text-xs text-destructive">
              {validation.error.issues
                .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
                .join(' · ')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onSave} disabled={!dirty || busy}>
              {t('automations.editor.save')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onPreview}
              disabled={busy || !validation.success}
            >
              {t('automations.editor.preview')}
            </Button>
            <Button
              type="button"
              onClick={onRun}
              disabled={busy || Boolean(activeRunId) || !validation.success}
            >
              {t('automations.editor.run')}
            </Button>
            {activeRunId && (
              <Button type="button" variant="destructive" onClick={onCancel}>
                {t('automations.editor.cancel')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      <StepList
        steps={value.steps}
        statuses={stepStatuses}
        onEdit={setEditIndex}
        onDelete={setDeleteIndex}
        onMove={moveStep}
        onAdd={() => setAddOpen(true)}
      />
      <AddStepDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdd={(step) => updateDefinition({ steps: [...value.steps, step] })}
      />
      <Dialog
        open={editIndex !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditIndex(undefined)
        }}
        className="max-w-3xl"
      >
        <DialogHeader onClose={() => setEditIndex(undefined)}>
          <DialogTitle>{t('automations.editor.editStepTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          {editIndex !== undefined && value.steps[editIndex] && (
            <StepForm
              step={value.steps[editIndex]}
              onChange={(step) => updateStep(editIndex, step)}
            />
          )}
        </DialogBody>
      </Dialog>
      <Dialog
        open={deleteIndex !== undefined}
        onOpenChange={(open) => {
          if (!open) setDeleteIndex(undefined)
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('automations.editor.deleteStep.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">
            {t('automations.editor.deleteStep.description')}
          </p>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteIndex(undefined)}>
            {t('automations.editor.deleteStep.cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => deleteIndex !== undefined && deleteStep(deleteIndex)}
          >
            {t('automations.editor.deleteStep.confirm')}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  )
}
