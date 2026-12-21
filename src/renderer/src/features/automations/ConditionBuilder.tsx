import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Select } from '@renderer/components/ui/select'
import { Badge } from '@renderer/components/ui/badge'
import type { ConditionBuilderModel, ConditionBuilderRow } from './conditionModel'
import { isSafeRegexRight } from './conditionModel'

interface Props {
  value: ConditionBuilderModel | null
  onChange: (value: ConditionBuilderModel | null) => void
}

const operators: Array<{ value: ConditionBuilderRow['op']; label: string }> = [
  { value: 'eq', label: 'Eşittir' },
  { value: 'neq', label: 'Eşit değil' },
  { value: 'gt', label: 'Büyüktür' },
  { value: 'gte', label: 'Büyük/eşit' },
  { value: 'lt', label: 'Küçüktür' },
  { value: 'lte', label: 'Küçük/eşit' },
  { value: 'contains', label: 'İçerir' },
  { value: 'startsWith', label: 'İle başlar' },
  { value: 'endsWith', label: 'İle biter' },
  { value: 'matches', label: 'Regex eşleşir' }
]

const builtInVars = ['fileSizeMB', 'fileCount', 'fileName', 'fileExt', 'lastError', 'date', 'runId']

function Rule({
  row,
  onChange,
  onDelete
}: {
  row: ConditionBuilderRow
  onChange: (row: ConditionBuilderRow) => void
  onDelete: () => void
}): React.JSX.Element {
  return (
    <div className="grid gap-2 md:grid-cols-[1fr_150px_1fr_auto]">
      <div className="grid grid-cols-[92px_1fr] gap-2">
        <Select
          value={row.left.kind}
          onChange={(event) =>
            onChange({ ...row, left: { ...row.left, kind: event.target.value as 'var' | 'text' } })
          }
        >
          <option value="var">Değişken</option>
          <option value="text">Metin</option>
        </Select>
        {row.left.kind === 'var' ? (
          <Select
            value={row.left.value}
            onChange={(event) =>
              onChange({ ...row, left: { kind: 'var', value: event.target.value } })
            }
          >
            <option value="">Seç</option>
            {builtInVars.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            value={row.left.value}
            onChange={(event) =>
              onChange({ ...row, left: { kind: 'text', value: event.target.value } })
            }
          />
        )}
      </div>
      <Select
        value={row.op}
        onChange={(event) =>
          onChange({ ...row, op: event.target.value as ConditionBuilderRow['op'] })
        }
      >
        {operators.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-[92px_1fr] gap-2">
        <Select
          value={row.right.kind}
          onChange={(event) =>
            onChange({
              ...row,
              right: { ...row.right, kind: event.target.value as 'var' | 'text' }
            })
          }
        >
          <option value="text">Metin</option>
          <option value="var">Değişken</option>
        </Select>
        {row.right.kind === 'var' ? (
          <Select
            value={row.right.value}
            onChange={(event) =>
              onChange({ ...row, right: { kind: 'var', value: event.target.value } })
            }
          >
            <option value="">Seç</option>
            {builtInVars.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            value={row.right.value}
            onChange={(event) =>
              onChange({ ...row, right: { kind: 'text', value: event.target.value } })
            }
          />
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onDelete}
        aria-label="Koşul kuralını sil"
      >
        <Trash2 />
      </Button>
    </div>
  )
}

export function ConditionBuilder({ value, onChange }: Props): React.JSX.Element {
  const model = value
  function createRule(): ConditionBuilderRow {
    return {
      id: crypto.randomUUID(),
      left: { kind: 'var', value: 'fileSizeMB' },
      op: 'gt',
      right: { kind: 'text', value: '100' }
    }
  }
  function addRule(): void {
    const rule = createRule()
    if (!model) onChange({ kind: 'rule', rule })
    else if (model.kind === 'rule')
      onChange({
        kind: 'group',
        join: 'and',
        negate: false,
        children: [model, { kind: 'rule', rule }]
      })
    else onChange({ ...model, children: [...model.children, { kind: 'rule', rule }] })
  }
  function removeModel(target: ConditionBuilderModel): void {
    if (!model || model === target) {
      onChange(null)
      return
    }
    if (model.kind === 'group')
      onChange({ ...model, children: model.children.filter((item) => item !== target) })
  }

  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Koşul</span>
        {model && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            Temizle
          </Button>
        )}
      </div>
      {!model ? (
        <Button type="button" variant="outline" size="sm" onClick={addRule}>
          <Plus /> Koşul ekle
        </Button>
      ) : model.kind === 'rule' ? (
        <>
          <Rule
            row={model.rule}
            onChange={(rule) => onChange({ kind: 'rule', rule })}
            onDelete={() => removeModel(model)}
          />
          {model.rule.op === 'matches' && !isSafeRegexRight(model.rule) && (
            <p className="text-xs text-amber-400">
              Regex uzun veya geri izleme riski taşıyor olabilir.
            </p>
          )}
        </>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Select
              value={model.join}
              onChange={(event) => onChange({ ...model, join: event.target.value as 'and' | 'or' })}
            >
              <option value="and">VE</option>
              <option value="or">VEYA</option>
            </Select>
            <Button
              type="button"
              variant={model.negate ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => onChange({ ...model, negate: !model.negate })}
            >
              DEĞİL
            </Button>
          </div>
          {model.children.map((child, index) =>
            child.kind === 'rule' ? (
              <Rule
                key={child.rule.id}
                row={child.rule}
                onChange={(rule) =>
                  onChange({
                    ...model,
                    children: model.children.map((item, itemIndex) =>
                      itemIndex === index ? { kind: 'rule', rule } : item
                    )
                  })
                }
                onDelete={() => removeModel(child)}
              />
            ) : (
              <Badge key={index}>İç grup</Badge>
            )
          )}
          <Button type="button" variant="outline" size="sm" onClick={addRule}>
            <Plus /> Kural ekle
          </Button>
        </div>
      )}
    </div>
  )
}
