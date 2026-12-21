import { useState } from 'react'
import type { AutomationStep, Condition } from '../../../../shared/schemas/automation'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Select } from '@renderer/components/ui/select'
import { Checkbox } from '@renderer/components/ui/checkbox'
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
          Seç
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
        <label className="text-xs text-muted-foreground">Uzantılar (virgülle)</label>
        <Input
          value={extensionText}
          onChange={(event) => applyExtensions(event.target.value)}
          placeholder="pdf, docx"
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">İsim kalıbı</label>
        <Input
          value={typeof value.namePattern === 'string' ? value.namePattern : ''}
          onChange={(event) => onChange({ ...value, namePattern: event.target.value || undefined })}
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Min. boyut (MB)</label>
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
        <label className="text-xs text-muted-foreground">Maks. boyut (MB)</label>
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
    const result = validateCondition(model)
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
            label="Taranacak klasör"
            folder
            value={String(params.dir ?? '')}
            onChange={(value) => setParams({ ...params, dir: value })}
          />
          <Checkbox
            checked={Boolean(params.recursive)}
            onChange={(event) => setParams({ ...params, recursive: event.target.checked })}
          />
          <span className="ml-2 text-sm">Alt klasörler dahil</span>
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
            label="Hedef klasör"
            folder
            value={String(params.targetDir ?? '')}
            onChange={(value) => setParams({ ...params, targetDir: value })}
          />
          <label className="text-xs text-muted-foreground">Çakışma politikası</label>
          <Select
            value={String(params.overwrite ?? 'rename')}
            onChange={(event) => setParams({ ...params, overwrite: event.target.value })}
          >
            <option value="skip">Atla</option>
            <option value="rename">Yeniden adlandır</option>
            <option value="overwrite">Üzerine yaz</option>
          </Select>
          {step.type === 'copyFile' && (
            <>
              <Checkbox
                checked={Boolean(params.preserveTimestamps)}
                onChange={(event) =>
                  setParams({ ...params, preserveTimestamps: event.target.checked })
                }
              />
              <span className="ml-2 text-sm">Tarihleri koru</span>
            </>
          )}
        </>
      )
      break
    case 'renameFile':
      specific = (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Desen ({'{n}'})</label>
          <Input
            value={String(params.pattern ?? '')}
            onChange={(event) => setParams({ ...params, pattern: event.target.value })}
            placeholder="dosya_{n}"
          />
        </div>
      )
      break
    case 'createFolder':
      specific = (
        <FieldPicker
          label="Oluşturulacak yol"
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
            label="Çıktı PDF yolu"
            value={String(params.outputPath ?? '')}
            onChange={(value) => setParams({ ...params, outputPath: value })}
          />
          <Checkbox
            checked={Boolean(params.overwrite)}
            onChange={(event) => setParams({ ...params, overwrite: event.target.checked })}
          />
          <span className="ml-2 text-sm">Üzerine yaz</span>
        </>
      )
      break
    case 'splitPdf':
      specific = (
        <>
          <FieldPicker
            label="Girdi PDF"
            files
            value={String(params.input ?? '')}
            onChange={(value) => setParams({ ...params, input: value })}
          />
          <FieldPicker
            label="Çıktı klasörü"
            folder
            value={String(params.outputDir ?? '')}
            onChange={(value) => setParams({ ...params, outputDir: value })}
          />
          <label className="text-xs text-muted-foreground">Bölme modu</label>
          <Select
            value={String(params.mode)}
            onChange={(event) => setParams({ ...params, mode: event.target.value })}
          >
            <option value="everyPage">Her sayfa</option>
            <option value="ranges">Aralıklar</option>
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
            <label className="text-xs text-muted-foreground">Uygulama adı</label>
            <Input
              value={String(params.name ?? '')}
              onChange={(event) => setParams({ ...params, name: event.target.value })}
            />
          </div>
          <FieldPicker
            label="Uygulama yolu (opsiyonel)"
            files
            value={String(params.path ?? '')}
            onChange={(value) => setParams({ ...params, path: value })}
          />
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Argümanlar (virgülle)</label>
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
          label="Açılacak klasör"
          folder
          value={String(params.path ?? '')}
          onChange={(value) => setParams({ ...params, path: value })}
        />
      )
      break
    case 'openDocument':
      specific = (
        <FieldPicker
          label="Açılacak belge"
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
            {Math.floor(Number(params.milliseconds ?? 0) / 1000)} saniye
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
            placeholder="Başlık"
          />
          <textarea
            className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm"
            value={String(params.message ?? '')}
            onChange={(event) => setParams({ ...params, message: event.target.value })}
            placeholder="Mesaj"
          />
          <Input
            value={String(params.confirmText ?? '')}
            onChange={(event) => setParams({ ...params, confirmText: event.target.value })}
            placeholder="Onay metni"
          />
          <Input
            value={String(params.cancelText ?? '')}
            onChange={(event) => setParams({ ...params, cancelText: event.target.value })}
            placeholder="İptal metni"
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
            placeholder="Başlık"
          />
          <textarea
            className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm"
            value={String(params.message ?? '')}
            onChange={(event) => setParams({ ...params, message: event.target.value })}
            placeholder="Mesaj"
          />
          <Select
            value={String(params.level ?? 'info')}
            onChange={(event) => setParams({ ...params, level: event.target.value })}
          >
            <option value="info">Bilgi</option>
            <option value="warning">Uyarı</option>
            <option value="error">Hata</option>
          </Select>
        </>
      )
      break
    case 'report':
      specific = (
        <>
          <FieldPicker
            label="Rapor çıktı yolu"
            value={String(params.outputPath ?? '')}
            onChange={(value) => setParams({ ...params, outputPath: value })}
          />
          <Select
            value={String(params.format ?? 'json')}
            onChange={(event) => setParams({ ...params, format: event.target.value })}
          >
            <option value="json">JSON</option>
            <option value="md">Markdown</option>
            <option value="txt">Metin</option>
          </Select>
          <Checkbox
            checked={params.includeSteps !== false}
            onChange={(event) => setParams({ ...params, includeSteps: event.target.checked })}
          />
          <span className="ml-2 text-sm">Adım ayrıntılarını ekle</span>
        </>
      )
      break
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Adım kimliği</label>
          <Input
            value={step.id}
            onChange={(event) => onChange({ ...step, id: event.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Hata davranışı</label>
          <Select
            value={step.onError ?? 'stop'}
            onChange={(event) =>
              onChange({ ...step, onError: event.target.value as 'stop' | 'skip' })
            }
          >
            <option value="stop">Durdur</option>
            <option value="skip">Atla</option>
          </Select>
        </div>
      </div>
      <div className="grid gap-3">{specific}</div>
      <ConditionBuilder value={conditionModel} onChange={setCondition} />
      {conditionError && <p className="text-xs text-destructive">{conditionError}</p>}
    </div>
  )
}
