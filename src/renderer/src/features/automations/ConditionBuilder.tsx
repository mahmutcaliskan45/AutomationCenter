import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Select } from '@renderer/components/ui/select'
import { Badge } from '@renderer/components/ui/badge'
import { useTranslation } from '@renderer/hooks/useTranslation'
import type { ConditionBuilderModel, ConditionBuilderRow } from './conditionModel'
import {
  BUILT_IN_CONDITION_VARS,
  CONDITION_KIND_KEYS,
  CONDITION_OP_KEYS,
  CONDITION_VAR_KEYS,
  isSafeRegexRight
} from './conditionModel'

interface Props {
  value: ConditionBuilderModel | null
  onChange: (value: ConditionBuilderModel | null) => void
}

const OPERATOR_ORDER: ConditionBuilderRow['op'][] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'contains',
  'startsWith',
  'endsWith',
  'matches'
]

function Rule({
  row,
  onChange,
  onDelete
}: {
  row: ConditionBuilderRow
  onChange: (row: ConditionBuilderRow) => void
  onDelete: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="grid gap-2 md:grid-cols-[1fr_150px_1fr_auto]">
      <div className="grid grid-cols-[92px_1fr] gap-2">
        <Select
          value={row.left.kind}
          onChange={(event) =>
            onChange({ ...row, left: { ...row.left, kind: event.target.value as 'var' | 'text' } })
          }
        >
          <option value="var">{t(CONDITION_KIND_KEYS.var)}</option>
          <option value="text">{t(CONDITION_KIND_KEYS.text)}</option>
        </Select>
        {row.left.kind === 'var' ? (
          <Select
            value={row.left.value}
            onChange={(event) =>
              onChange({ ...row, left: { kind: 'var', value: event.target.value } })
            }
          >
            <option value="">{t('automations.condition.selectVar')}</option>
            {BUILT_IN_CONDITION_VARS.map((item) => (
              <option key={item} value={item}>
                {t(CONDITION_VAR_KEYS[item])}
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
        {OPERATOR_ORDER.map((op) => (
          <option key={op} value={op}>
            {t(CONDITION_OP_KEYS[op])}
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
          <option value="text">{t(CONDITION_KIND_KEYS.text)}</option>
          <option value="var">{t(CONDITION_KIND_KEYS.var)}</option>
        </Select>
        {row.right.kind === 'var' ? (
          <Select
            value={row.right.value}
            onChange={(event) =>
              onChange({ ...row, right: { kind: 'var', value: event.target.value } })
            }
          >
            <option value="">{t('automations.condition.selectVar')}</option>
            {BUILT_IN_CONDITION_VARS.map((item) => (
              <option key={item} value={item}>
                {t(CONDITION_VAR_KEYS[item])}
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
        aria-label={t('automations.condition.removeRule')}
      >
        <Trash2 />
      </Button>
    </div>
  )
}

export function ConditionBuilder({ value, onChange }: Props): React.JSX.Element {
  const { t } = useTranslation()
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
        <span className="text-sm font-medium">{t('automations.condition.title')}</span>
        {model && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            {t('automations.condition.clear')}
          </Button>
        )}
      </div>
      {!model ? (
        <Button type="button" variant="outline" size="sm" onClick={addRule}>
          <Plus /> {t('automations.condition.add')}
        </Button>
      ) : model.kind === 'rule' ? (
        <>
          <Rule
            row={model.rule}
            onChange={(rule) => onChange({ kind: 'rule', rule })}
            onDelete={() => removeModel(model)}
          />
          {model.rule.op === 'matches' && !isSafeRegexRight(model.rule) && (
            <p className="text-xs text-amber-400">{t('automations.condition.regexWarning')}</p>
          )}
        </>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Select
              value={model.join}
              onChange={(event) => onChange({ ...model, join: event.target.value as 'and' | 'or' })}
            >
              <option value="and">{t('automations.condition.join.and')}</option>
              <option value="or">{t('automations.condition.join.or')}</option>
            </Select>
            <Button
              type="button"
              variant={model.negate ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => onChange({ ...model, negate: !model.negate })}
            >
              {t('automations.condition.not')}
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
              <Badge key={index}>{t('automations.condition.innerGroup')}</Badge>
            )
          )}
          <Button type="button" variant="outline" size="sm" onClick={addRule}>
            <Plus /> {t('automations.condition.addRule')}
          </Button>
        </div>
      )}
    </div>
  )
}
