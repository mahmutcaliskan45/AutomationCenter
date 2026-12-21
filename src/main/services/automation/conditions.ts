import type {
  Condition,
  ConditionContext,
  ConditionValue
} from '../../../shared/schemas/automation'

const MAX_REGEX_LENGTH = 256

function resolveValue(value: ConditionValue, ctx: ConditionContext): string | number | boolean {
  if (typeof value !== 'object') return value
  const key = value.var
  const builtins: Record<string, string | number | undefined> = {
    fileCount: ctx.state.files.length,
    lastError: ctx.state.lastError,
    fileName: ctx.currentFile?.fileName,
    fileExt: ctx.currentFile?.fileExt,
    filePath: ctx.currentFile?.filePath,
    fileSizeMB: ctx.currentFile?.fileSizeMB,
    date: new Date().toISOString(),
    runId: ctx.runId
  }
  if (Object.prototype.hasOwnProperty.call(builtins, key)) {
    const result = builtins[key]
    if (result === undefined) throw new Error(`Koşul değişkeni bağlamda kullanılamıyor: ${key}`)
    return result
  }
  if (Object.prototype.hasOwnProperty.call(ctx.vars, key)) return ctx.vars[key]
  throw new Error(`Koşulda bilinmeyen değişken: ${key}`)
}

function asNumber(value: string | number | boolean): number | undefined {
  if (typeof value === 'boolean') return Number(value)
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function safeRegex(pattern: string): RegExp {
  if (pattern.length > MAX_REGEX_LENGTH) {
    throw new Error(`Koşul regex'i ${MAX_REGEX_LENGTH} karakterden uzun olamaz`)
  }
  // Ban backreferences, lookarounds and quantified groups; allow at most one simple quantifier.
  if (/\\[1-9]|\(\?|\([^)]*\)[+*{]/.test(pattern)) {
    throw new Error('Koşul regex’i güvenli olmayan bir yapı içeriyor')
  }
  let escaped = false
  let quantifiers = 0
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index]
    if (escaped) {
      escaped = false
      continue
    }
    if (character === '\\') {
      escaped = true
      continue
    }
    if (character === '*' || character === '+' || character === '?') quantifiers += 1
    if (character === '{' && /^\{\d+(?:,\d*)?\}/.test(pattern.slice(index))) quantifiers += 1
    if (quantifiers > 1) throw new Error('Koşul regex’i birden fazla tekrar işleci içeremez')
  }
  try {
    return new RegExp(pattern, 'i')
  } catch (error) {
    throw new Error(
      `Geçersiz koşul regex’i: ${error instanceof Error ? error.message : 'regex derlenemedi'}`,
      { cause: error }
    )
  }
}

function evaluateComparison(
  condition: Extract<Condition, { op: string }>,
  ctx: ConditionContext
): boolean {
  if (condition.right === undefined) {
    throw new Error(`'${condition.op}' koşulu için right değeri gerekli`)
  }
  const left = resolveValue(condition.left, ctx)
  const right = resolveValue(condition.right, ctx)

  if (condition.op === 'matches') return safeRegex(String(right)).test(String(left))
  if (condition.op === 'contains')
    return String(left).toLocaleLowerCase().includes(String(right).toLocaleLowerCase())
  if (condition.op === 'startsWith')
    return String(left).toLocaleLowerCase().startsWith(String(right).toLocaleLowerCase())
  if (condition.op === 'endsWith')
    return String(left).toLocaleLowerCase().endsWith(String(right).toLocaleLowerCase())

  const leftNumber = asNumber(left)
  const rightNumber = asNumber(right)
  const comparableLeft =
    leftNumber !== undefined && rightNumber !== undefined ? leftNumber : String(left)
  const comparableRight =
    leftNumber !== undefined && rightNumber !== undefined ? rightNumber : String(right)
  switch (condition.op) {
    case 'eq':
      return comparableLeft === comparableRight
    case 'neq':
      return comparableLeft !== comparableRight
    case 'gt':
      return comparableLeft > comparableRight
    case 'gte':
      return comparableLeft >= comparableRight
    case 'lt':
      return comparableLeft < comparableRight
    case 'lte':
      return comparableLeft <= comparableRight
  }
}

export function evaluateCondition(
  condition: Condition,
  ctx: ConditionContext
): { result: boolean; reason?: string } {
  if ('and' in condition) {
    for (const child of condition.and) {
      const evaluated = evaluateCondition(child, ctx)
      if (!evaluated.result) return { result: false, reason: evaluated.reason }
    }
    return { result: true }
  }
  if ('or' in condition) {
    for (const child of condition.or) {
      const evaluated = evaluateCondition(child, ctx)
      if (evaluated.result) return { result: true }
    }
    return { result: false, reason: 'OR koşullarının hiçbiri sağlanmadı' }
  }
  if ('not' in condition) {
    const evaluated = evaluateCondition(condition.not, ctx)
    return evaluated.result ? { result: false, reason: 'NOT koşulu sağlanmadı' } : { result: true }
  }
  const result = evaluateComparison(condition, ctx)
  return result ? { result: true } : { result: false, reason: `Koşul sağlanmadı (${condition.op})` }
}
