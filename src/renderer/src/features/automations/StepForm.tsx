import { useState } from 'react'
import type { AutomationStep, Condition } from '../../../../shared/schemas/automation'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Select } from '@renderer/components/ui/select'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { ConditionBuilder } from './ConditionBuilder'
import type { ConditionBuilderModel } from './conditionModel'
import { conditionToBuilder, validateCondition } from './conditionModel'

interface Props {
  step: AutomationStep
  onChange: (step: AutomationStep) => void
}

function FieldPicker({
  label,
  value,
  onChange,
  folder = false,
  files = false
}: {
  label: string
  value: string
  onChange: (value: string) => void
  folder?: boolean
  files?: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  async function pick(): Promise<void> {
    if (folder) {
      const response = await window.api.files.pickFolder()
      if (response.ok && response.data) onChange(response.data)
    } else if (files) {
      const response = await window.api.files.pickFiles()
      if (response.ok && response.data?.length) onChange(response.data.join(','))
    }
  }
  return (
    <div className="space-y-1">
      <label className="text-xs text-muted-foreground">{label}</label>
      <div className="flex gap-2">
        <Input value={value} onChange={(event) => onChange(event.target.value)} />
        <Button
          type="button"
          variant="outline"
          onClick={() => void pick()}
          disabled={!folder && !files}
        >
          {t('automations.steps.common.pick')}
        </Button>
      </div>
    </div>
  )
}

function FileFilterFields({
  value,
  onChange
}: {
  value: Record<string, unknown>
  onChange: (value: Record<string, unknown>) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const extensions = Array.isArray(value.extensions) ? (value.extensions as string[]) : []
  const [extensionText, setExtensionText] = useState(extensions.join(', '))
  function applyExtensions(text: string): void {
    setExtensionText(text)
    onChange({
      ...value,
      extensions: text
        .split(',')
        .map((item) => item.trim().replace(/^\./, ''))
        .filter(Boolean)
    })
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">
          {t('automations.steps.common.filter.extensions')}
        </label>
        <Input
          value={extensionText}
          onChange={(event) => applyExtensions(event.target.value)}
          placeholder="pdf, docx"
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">
          {t('automations.steps.common.filter.namePattern')}
        </label>
        <Input
          value={typeof value.namePattern === 'string' ? value.namePattern : ''}
          onChange={(event) => onChange({ ...value, namePattern: event.target.value || undefined })}
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">
          {t('automations.steps.common.filter.minSizeMB')}
        </label>
        <Input
          type="number"
          value={typeof value.minSizeMB === 'number' ? value.minSizeMB : ''}
          onChange={(event) =>
            onChange({
              ...value,
              minSizeMB: event.target.value ? Number(event.target.value) : undefined
            })
          }
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">
          {t('automations.steps.common.filter.maxSizeMB')}
        </label>
        <Input
          type="number"
          value={typeof value.maxSizeMB === 'number' ? value.maxSizeMB : ''}
          onChange={(event) =>
            onChange({
              ...value,
              maxSizeMB: event.target.value ? Number(event.target.value) : undefined
            })
          }
        />
      </div>
    </div>
  )
}

export function StepForm({ step, onChange }: Props): React.JSX.Element {
  const { t } = useTranslation()
  const [conditionModel, setConditionModel] = useState<ConditionBuilderModel | null>(() =>
    step.condition ? conditionToBuilder(step.condition as Condition) : null
  )
  const [conditionError, setConditionError] = useState<string>()
  function setParams(params: Record<string, unknown>): void {
    onChange({ ...step, params } as AutomationStep)
  }
  function setCondition(model: ConditionBuilderModel | null): void {
    setConditionModel(model)
    if (!model) {
      setConditionError(undefined)
      onChange({ ...step, condition: undefined })
      return
    }
    const result = validateCondition(model, t)
    setConditionError(result.ok ? undefined : result.error)
    if (result.ok) onChange({ ...step, condition: result.data })
  }

  const params = step.params as unknown as Record<string, unknown>
  let specific: React.ReactNode = null
  switch (step.type) {
    case 'scanFolder':
      specific = (
        <>
          <FieldPicker
            label={t('automations.steps.scanFolder.dir.label')}
            folder
            value={String(params.dir ?? '')}
            onChange={(value) => setParams({ ...params, dir: value })}
          />
          <Checkbox
            checked={Boolean(params.recursive)}
            onChange={(event) => setParams({ ...params, recursive: event.target.checked })}
          />
          <span className="ml-2 text-sm">{t('automations.steps.scanFolder.recursive')}</span>
          {params.filter && (
            <FileFilterFields
              value={params.filter as Record<string, unknown>}
              onChange={(filter) => setParams({ ...params, filter })}
            />
          )}
        </>
      )
      break
    case 'filterFiles':
      specific = (
        <FileFilterFields
          value={(params.filter as Record<string, unknown>) ?? {}}
          onChange={(filter) => setParams({ filter })}
        />
      )
      break
    case 'moveFile':
    case 'copyFile':
      specific = (
        <>
          <FieldPicker
            label={t('automations.steps.moveFile.targetDir.label')}
            folder
            value={String(params.targetDir ?? '')}
            onChange={(value) => setParams({ ...params, targetDir: value })}
          />
          <label className="text-xs text-muted-foreground">
            {t('automations.steps.moveFile.overwrite.label')}
          </label>
          <Select
            value={String(params.overwrite ?? 'rename')}
            onChange={(event) => setParams({ ...params, overwrite: event.target.value })}
          >
            <option value="skip">{t('automations.steps.moveFile.overwrite.skip')}</option>
            <option value="rename">{t('automations.steps.moveFile.overwrite.rename')}</option>
            <option value="overwrite">
              {t('automations.steps.moveFile.overwrite.overwrite')}
            </option>
          </Select>
          {step.type === 'copyFile' && (
            <>
              <Checkbox
                checked={Boolean(params.preserveTimestamps)}
                onChange={(event) =>
                  setParams({ ...params, preserveTimestamps: event.target.checked })
                }
              />
              <span className="ml-2 text-sm">
                {t('automations.steps.copyFile.preserveTimestamps')}
              </span>
            </>
          )}
        </>
      )
      break
    case 'renameFile':
      specific = (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {t('automations.steps.renameFile.pattern.label')}
          </label>
          <Input
            value={String(params.pattern ?? '')}
            onChange={(event) => setParams({ ...params, pattern: event.target.value })}
            placeholder={t('automations.steps.renameFile.pattern.placeholder')}
          />
        </div>
      )
      break
    case 'createFolder':
      specific = (
        <FieldPicker
          label={t('automations.steps.createFolder.path.label')}
          folder
          value={String(params.path ?? '')}
          onChange={(value) => setParams({ ...params, path: value })}
        />
      )
      break
    case 'mergePdf':
      specific = (
        <>
          <FieldPicker
            label={t('automations.steps.mergePdf.outputPath.label')}
            value={String(params.outputPath ?? '')}
            onChange={(value) => setParams({ ...params, outputPath: value })}
          />
          <Checkbox
            checked={Boolean(params.overwrite)}
            onChange={(event) => setParams({ ...params, overwrite: event.target.checked })}
          />
          <span className="ml-2 text-sm">{t('automations.steps.mergePdf.overwrite')}</span>
        </>
      )
      break
    case 'splitPdf':
      specific = (
        <>
          <FieldPicker
            label={t('automations.steps.splitPdf.input.label')}
            files
            value={String(params.input ?? '')}
            onChange={(value) => setParams({ ...params, input: value })}
          />
          <FieldPicker
            label={t('automations.steps.splitPdf.outputDir.label')}
            folder
            value={String(params.outputDir ?? '')}
            onChange={(value) => setParams({ ...params, outputDir: value })}
          />
          <label className="text-xs text-muted-foreground">
            {t('automations.steps.splitPdf.mode.label')}
          </label>
          <Select
            value={String(params.mode)}
            onChange={(event) => setParams({ ...params, mode: event.target.value })}
          >
            <option value="everyPage">{t('automations.steps.splitPdf.mode.everyPage')}</option>
            <option value="ranges">{t('automations.steps.splitPdf.mode.ranges')}</option>
          </Select>
          {params.mode === 'ranges' && (
            <Input
              value={(params.ranges as string[] | undefined)?.join(', ') ?? ''}
              onChange={(event) =>
                setParams({
                  ...params,
                  ranges: event.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean)
                })
              }
              placeholder="1-3, 5"
            />
          )}
        </>
      )
      break
    case 'launchApp':
      specific = (
        <>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">
              {t('automations.steps.launchApp.name.label')}
            </label>
            <Input
              value={String(params.name ?? '')}
              onChange={(event) => setParams({ ...params, name: event.target.value })}
            />
          </div>
          <FieldPicker
            label={t('automations.steps.launchApp.path.label')}
            files
            value={String(params.path ?? '')}
            onChange={(value) => setParams({ ...params, path: value })}
          />
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">
              {t('automations.steps.launchApp.args.label')}
            </label>
            <Input
              value={(params.args as string[] | undefined)?.join(', ') ?? ''}
              onChange={(event) =>
                setParams({
                  ...params,
                  args: event.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean)
                })
              }
            />
          </div>
        </>
      )
      break
    case 'openFolder':
      specific = (
        <FieldPicker
          label={t('automations.steps.openFolder.path.label')}
          folder
          value={String(params.path ?? '')}
          onChange={(value) => setParams({ ...params, path: value })}
        />
      )
      break
    case 'openDocument':
      specific = (
        <FieldPicker
          label={t('automations.steps.openDocument.path.label')}
          files
          value={String(params.path ?? '')}
          onChange={(value) => setParams({ ...params, path: value })}
        />
      )
      break
    case 'wait':
      specific = (
        <>
          <Input
            type="number"
            min={0}
            max={3600000}
            value={String(params.milliseconds ?? 0)}
            onChange={(event) => setParams({ ...params, milliseconds: Number(event.target.value) })}
          />
          <p className="text-xs text-muted-foreground">
            {t('automations.steps.wait.milliseconds.hint', {
              seconds: Math.floor(Number(params.milliseconds ?? 0) / 1000)
            })}
          </p>
        </>
      )
      break
    case 'askUser':
      specific = (
        <>
          <Input
            value={String(params.title ?? '')}
            onChange={(event) => setParams({ ...params, title: event.target.value })}
            placeholder={t('automations.steps.askUser.title.placeholder')}
          />
          <textarea
            className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm"
            value={String(params.message ?? '')}
            onChange={(event) => setParams({ ...params, message: event.target.value })}
            placeholder={t('automations.steps.askUser.message.placeholder')}
          />
          <Input
            value={String(params.confirmText ?? '')}
            onChange={(event) => setParams({ ...params, confirmText: event.target.value })}
            placeholder={t('automations.steps.askUser.confirmText.placeholder')}
          />
          <Input
            value={String(params.cancelText ?? '')}
            onChange={(event) => setParams({ ...params, cancelText: event.target.value })}
            placeholder={t('automations.steps.askUser.cancelText.placeholder')}
          />
        </>
      )
      break
    case 'notify':
      specific = (
        <>
          <Input
            value={String(params.title ?? '')}
            onChange={(event) => setParams({ ...params, title: event.target.value })}
            placeholder={t('automations.steps.notify.title.placeholder')}
          />
          <textarea
            className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm"
            value={String(params.message ?? '')}
            onChange={(event) => setParams({ ...params, message: event.target.value })}
            placeholder={t('automations.steps.notify.message.placeholder')}
          />
          <Select
            value={String(params.level ?? 'info')}
            onChange={(event) => setParams({ ...params, level: event.target.value })}
          >
            <option value="info">{t('automations.steps.notify.level.info')}</option>
            <option value="warning">{t('automations.steps.notify.level.warning')}</option>
            <option value="error">{t('automations.steps.notify.level.error')}</option>
          </Select>
        </>
      )
      break
    case 'report':
      specific = (
        <>
          <FieldPicker
            label={t('automations.steps.report.outputPath.label')}
            value={String(params.outputPath ?? '')}
            onChange={(value) => setParams({ ...params, outputPath: value })}
          />
          <Select
            value={String(params.format ?? 'json')}
            onChange={(event) => setParams({ ...params, format: event.target.value })}
          >
            <option value="json">{t('automations.steps.report.format.json')}</option>
            <option value="md">{t('automations.steps.report.format.md')}</option>
            <option value="txt">{t('automations.steps.report.format.txt')}</option>
          </Select>
          <Checkbox
            checked={params.includeSteps !== false}
            onChange={(event) => setParams({ ...params, includeSteps: event.target.checked })}
          />
          <span className="ml-2 text-sm">{t('automations.steps.report.includeSteps')}</span>
        </>
      )
      break
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {t('automations.steps.common.id.label')}
          </label>
          <Input
            value={step.id}
            onChange={(event) => onChange({ ...step, id: event.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            {t('automations.steps.common.onError.label')}
          </label>
          <Select
            value={step.onError ?? 'stop'}
            onChange={(event) =>
              onChange({ ...step, onError: event.target.value as 'stop' | 'skip' })
            }
          >
            <option value="stop">{t('automations.step.onError.stop')}</option>
            <option value="skip">{t('automations.step.onError.skip')}</option>
          </Select>
        </div>
      </div>
      <div className="grid gap-3">{specific}</div>
      <ConditionBuilder value={conditionModel} onChange={setCondition} />
      {conditionError && <p className="text-xs text-destructive">{conditionError}</p>}
    </div>
  )
}
