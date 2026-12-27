import { t as translate, type I18nKey, type TranslationParams } from '../../../../shared/i18n'
import {
  conditionSchema,
  type Condition,
  type ConditionValue
} from '../../../../shared/schemas/automation'

type TranslateFn = (key: I18nKey, params?: TranslationParams) => string
const defaultTranslate: TranslateFn = (key, params) => translate(key, params, 'tr')

/** Koşul operatörlerinin görünen etiket anahtarları (ConditionBuilder kullanır). */
export const CONDITION_OP_KEYS = {
  eq: 'automations.condition.op.eq',
  neq: 'automations.condition.op.neq',
  gt: 'automations.condition.op.gt',
  gte: 'automations.condition.op.gte',
  lt: 'automations.condition.op.lt',
  lte: 'automations.condition.op.lte',
  contains: 'automations.condition.op.contains',
  startsWith: 'automations.condition.op.startsWith',
  endsWith: 'automations.condition.op.endsWith',
  matches: 'automations.condition.op.matches'
} as const satisfies Record<ConditionBuilderRow['op'], I18nKey>

/** Karşılaştırma değeri türlerinin görünen etiket anahtarları. */
export const CONDITION_KIND_KEYS = {
  var: 'automations.condition.kind.var',
  text: 'automations.condition.kind.text'
} as const satisfies Record<'var' | 'text', I18nKey>

/** Sol/sağ değer seçicisinde listelenen yerleşik değişkenler ve etiket anahtarları. */
export const BUILT_IN_CONDITION_VARS = [
  'fileSizeMB',
  'fileCount',
  'fileName',
  'fileExt',
  'lastError',
  'date',
  'runId'
] as const

export const CONDITION_VAR_KEYS: Record<
  (typeof BUILT_IN_CONDITION_VARS)[number],
  I18nKey
> = {
  fileSizeMB: 'automations.condition.vars.fileSizeMB',
  fileCount: 'automations.condition.vars.fileCount',
  fileName: 'automations.condition.vars.fileName',
  fileExt: 'automations.condition.vars.fileExt',
  lastError: 'automations.condition.vars.lastError',
  date: 'automations.condition.vars.date',
  runId: 'automations.condition.vars.runId'
}

export type ConditionBuilderRow = {
  id: string
  left: { kind: 'var' | 'text'; value: string }
  op:
    'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'startsWith' | 'endsWith' | 'matches'
  right: { kind: 'var' | 'text'; value: string }
}

export type ConditionBuilderModel =
  | { kind: 'rule'; rule: ConditionBuilderRow }
  | { kind: 'group'; join: 'and' | 'or'; negate: boolean; children: ConditionBuilderModel[] }

export function valueToText(value: ConditionValue): { kind: 'var' | 'text'; value: string } {
  if (typeof value === 'object' && value !== null && 'var' in value)
    return { kind: 'var', value: value.var }
  return { kind: 'text', value: String(value) }
}

export function textToValue(value: { kind: 'var' | 'text'; value: string }): ConditionValue {
  if (value.kind === 'var') return { var: value.value.trim() }
  const trimmed = value.value.trim()
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed) && trimmed !== '') {
    const number = Number(trimmed)
    if (Number.isFinite(number)) return number
  }
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  return value.value
}

export function conditionToBuilder(condition: Condition): ConditionBuilderModel {
  if ('and' in condition)
    return {
      kind: 'group',
      join: 'and',
      negate: false,
      children: condition.and.map(conditionToBuilder)
    }
  if ('or' in condition)
    return {
      kind: 'group',
      join: 'or',
      negate: false,
      children: condition.or.map(conditionToBuilder)
    }
  if ('not' in condition) {
    const child = conditionToBuilder(condition.not)
    return child.kind === 'rule'
      ? { kind: 'group', join: 'and', negate: true, children: [child] }
      : { ...child, negate: !child.negate }
  }
  return {
    kind: 'rule',
    rule: {
      id: crypto.randomUUID(),
      left: valueToText(condition.left),
      op: condition.op,
      right: valueToText(condition.right ?? '')
    }
  }
}

export function builderToCondition(model: ConditionBuilderModel): Condition {
  if (model.kind === 'rule') {
    const rule = model.rule
    const condition: Condition = {
      op: rule.op,
      left: textToValue(rule.left),
      right: textToValue(rule.right)
    }
    return condition
  }
  const condition: Condition =
    model.join === 'and'
      ? { and: model.children.map(builderToCondition) }
      : { or: model.children.map(builderToCondition) }
  return model.negate ? { not: condition } : condition
}

export function validateCondition(
  model: ConditionBuilderModel,
  t: TranslateFn = defaultTranslate
): { ok: true; data: Condition } | { ok: false; error: string } {
  try {
    const ast = builderToCondition(model)
    const parsed = conditionSchema.safeParse(ast)
    if (!parsed.success)
      return { ok: false, error: parsed.error.issues.map((issue) => issue.message).join('; ') }
    return { ok: true, data: parsed.data }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : t('automations.condition.invalid')
    }
  }
}

export function isSafeRegexRight(rule: ConditionBuilderRow): boolean {
  if (rule.op !== 'matches') return true
  const pattern = rule.right.value
  return pattern.length <= 200 && !/\\[1-9]|\(\?|\([^)]*\)[+*{]/.test(pattern)
}
