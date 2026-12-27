import type { I18nKey, TranslationParams } from '../../../../shared/i18n'
import type { FileFilter } from '../../../../shared/types/api'

type Translate = (key: I18nKey, params?: TranslationParams) => string

export interface FilterFormValues {
  extensions: string
  nameContains: string
  minSizeMb: string
  maxSizeMb: string
  modifiedAfter: string
  modifiedBefore: string
}

export const EMPTY_FILTERS: FilterFormValues = {
  extensions: '',
  nameContains: '',
  minSizeMb: '',
  maxSizeMb: '',
  modifiedAfter: '',
  modifiedBefore: ''
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

function parseNonNegative(value: string): number | undefined {
  const trimmed = value.trim().replace(',', '.')
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

function isInvalidNonNegative(value: string): boolean {
  return value.trim().length > 0 && parseNonNegative(value) === undefined
}

function parseDayStart(value: string): number | undefined {
  if (!DATE_ONLY.test(value)) return undefined
  const timestamp = new Date(`${value}T00:00:00`).getTime()
  return Number.isNaN(timestamp) ? undefined : timestamp
}

function parseDayEnd(value: string): number | undefined {
  if (!DATE_ONLY.test(value)) return undefined
  const timestamp = new Date(`${value}T23:59:59.999`).getTime()
  return Number.isNaN(timestamp) ? undefined : timestamp
}

/** Form alanlarını servis filtresine çevirir; hiçbir ölçüt yoksa undefined. */
export function buildFileFilter(values: FilterFormValues): FileFilter | undefined {
  const filter: FileFilter = {}

  const extensions = Array.from(
    new Set(
      values.extensions
        .split(/[,\s;]+/)
        .map((part) => part.trim().replace(/^\.+/, '').toLowerCase())
        .filter(Boolean)
    )
  )
  if (extensions.length > 0) filter.extensions = extensions

  const nameContains = values.nameContains.trim()
  if (nameContains) filter.nameContains = nameContains

  const minMb = parseNonNegative(values.minSizeMb)
  if (minMb !== undefined) filter.minSizeBytes = Math.round(minMb * 1024 * 1024)
  const maxMb = parseNonNegative(values.maxSizeMb)
  if (maxMb !== undefined) filter.maxSizeBytes = Math.round(maxMb * 1024 * 1024)

  const after = parseDayStart(values.modifiedAfter)
  if (after !== undefined) filter.modifiedAfter = after
  const before = parseDayEnd(values.modifiedBefore)
  if (before !== undefined) filter.modifiedBefore = before

  return Object.keys(filter).length > 0 ? filter : undefined
}

/** Formu tarama öncesi doğrular; hata mesajı veya null döndürür. */
export function validateFilterForm(values: FilterFormValues, t: Translate): string | null {
  if (isInvalidNonNegative(values.minSizeMb) || isInvalidNonNegative(values.maxSizeMb)) {
    return t('files.filterBar.error.sizeInvalid')
  }
  const minMb = parseNonNegative(values.minSizeMb)
  const maxMb = parseNonNegative(values.maxSizeMb)
  if (minMb !== undefined && maxMb !== undefined && minMb > maxMb) {
    return t('files.filterBar.error.sizeOrder')
  }
  const after = parseDayStart(values.modifiedAfter)
  const before = parseDayEnd(values.modifiedBefore)
  if (after !== undefined && before !== undefined && after > before) {
    return t('files.filterBar.error.dateOrder')
  }
  return null
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  const digits = value >= 100 ? 0 : 1
  return `${value.toLocaleString('tr-TR', { maximumFractionDigits: digits })} ${units[unitIndex]}`
}

const dateFormatter = new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'short',
  timeStyle: 'short'
})

export function formatDate(ms: number): string {
  if (!Number.isFinite(ms)) return '—'
  return dateFormatter.format(new Date(ms))
}

export function formatDuration(ms: number, t: Translate): string {
  if (!Number.isFinite(ms) || ms < 0) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ${t('files.format.seconds')}`
}

/** Renderer'da node:path kullanmadan dosya adını ayıklar. */
export function baseName(targetPath: string): string {
  const parts = targetPath.split(/[\\/]/).filter(Boolean)
  return parts.length > 0 ? parts[parts.length - 1] : targetPath
}

export function extLabel(ext: string): string {
  return ext.toUpperCase()
}

export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}
