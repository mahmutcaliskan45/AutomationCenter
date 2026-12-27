import type { LucideIcon } from 'lucide-react'
import {
  Bell,
  Clock3,
  Copy,
  FolderInput,
  FolderOpen,
  Files,
  Filter,
  FileQuestion,
  FileText,
  Merge,
  Play,
  FileSpreadsheet,
  Split,
  Tag
} from 'lucide-react'
import { t as translate, type I18nKey, type TranslationParams } from '../../../../shared/i18n'
import type { AutomationStep, StepType } from '../../../../shared/schemas/automation'

export type TranslateFn = (key: I18nKey, params?: TranslationParams) => string

const defaultTranslate: TranslateFn = (key, params) => translate(key, params, 'tr')

export type StepCategory = 'files' | 'pdf' | 'apps' | 'flow'

/** Adım ekleme dialogundaki kategori sırası. */
export const STEP_CATEGORIES: StepCategory[] = ['files', 'pdf', 'apps', 'flow']

export interface StepMeta {
  type: StepType
  labelKey: I18nKey
  category: StepCategory
  icon: LucideIcon
  summary: (
    step: { type: StepType; params: Record<string, unknown>; id: string },
    t?: TranslateFn
  ) => string
}

const pathSummary = (value: unknown, t: TranslateFn): string =>
  typeof value === 'string' && value ? value : t('automations.stepMeta.noPath')

type StepSummaryInput = { type: StepType; params: Record<string, unknown>; id: string }
type RawStepMeta = Omit<StepMeta, 'summary'> & {
  summary: (step: StepSummaryInput, t: TranslateFn) => string
}

const RAW_STEP_META: Record<StepType, RawStepMeta> = {
  scanFolder: {
    type: 'scanFolder',
    labelKey: 'automations.stepType.scanFolder',
    category: 'files',
    icon: Files,
    summary: (step, t) =>
      step.type === 'scanFolder'
        ? t('automations.stepMeta.scanFolder.summary', {
            path: pathSummary(step.params.dir, t),
            suffix: step.params.recursive ? t('automations.stepMeta.scanFolder.recursive') : ''
          })
        : ''
  },
  moveFile: {
    type: 'moveFile',
    labelKey: 'automations.stepType.moveFile',
    category: 'files',
    icon: FolderInput,
    summary: (step, t) =>
      step.type === 'moveFile'
        ? t('automations.stepMeta.moveFile.summary', {
            path: pathSummary(step.params.targetDir, t),
            policy: String(step.params.overwrite ?? 'rename')
          })
        : ''
  },
  copyFile: {
    type: 'copyFile',
    labelKey: 'automations.stepType.copyFile',
    category: 'files',
    icon: Copy,
    summary: (step, t) =>
      step.type === 'copyFile'
        ? t('automations.stepMeta.copyFile.summary', {
            path: pathSummary(step.params.targetDir, t),
            policy: String(step.params.overwrite ?? 'rename')
          })
        : ''
  },
  renameFile: {
    type: 'renameFile',
    labelKey: 'automations.stepType.renameFile',
    category: 'files',
    icon: Tag,
    summary: (step, t) =>
      step.type === 'renameFile'
        ? t('automations.stepMeta.renameFile.summary', { pattern: String(step.params.pattern) })
        : ''
  },
  createFolder: {
    type: 'createFolder',
    labelKey: 'automations.stepType.createFolder',
    category: 'files',
    icon: FolderOpen,
    summary: (step, t) =>
      step.type === 'createFolder'
        ? t('automations.stepMeta.createFolder.summary', {
            path: pathSummary(step.params.path, t)
          })
        : ''
  },
  filterFiles: {
    type: 'filterFiles',
    labelKey: 'automations.stepType.filterFiles',
    category: 'files',
    icon: Filter,
    summary: (step, t) =>
      step.type === 'filterFiles'
        ? summarizeFilter(
            (step.params.filter as Parameters<typeof summarizeFilter>[0]) ?? {},
            t
          )
        : ''
  },
  mergePdf: {
    type: 'mergePdf',
    labelKey: 'automations.stepType.mergePdf',
    category: 'pdf',
    icon: Merge,
    summary: (step, t) =>
      step.type === 'mergePdf'
        ? t('automations.stepMeta.mergePdf.summary', {
            path: pathSummary(step.params.outputPath, t)
          })
        : ''
  },
  splitPdf: {
    type: 'splitPdf',
    labelKey: 'automations.stepType.splitPdf',
    category: 'pdf',
    icon: Split,
    summary: (step, t) =>
      step.type === 'splitPdf'
        ? t('automations.stepMeta.splitPdf.summary', {
            mode:
              step.params.mode === 'everyPage'
                ? t('automations.stepMeta.splitPdf.everyPage')
                : t('automations.stepMeta.splitPdf.ranges'),
            path: pathSummary(step.params.outputDir, t)
          })
        : ''
  },
  launchApp: {
    type: 'launchApp',
    labelKey: 'automations.stepType.launchApp',
    category: 'apps',
    icon: Play,
    summary: (step, t) =>
      step.type === 'launchApp'
        ? t('automations.stepMeta.launchApp.summary', {
            name: String(step.params.name ?? ''),
            args:
              Array.isArray(step.params.args) && step.params.args.length
                ? t('automations.stepMeta.launchApp.argsSuffix', {
                    args: step.params.args.map(String).join(' ')
                  })
                : ''
          })
        : ''
  },
  openFolder: {
    type: 'openFolder',
    labelKey: 'automations.stepType.openFolder',
    category: 'apps',
    icon: FolderOpen,
    summary: (step, t) =>
      step.type === 'openFolder'
        ? t('automations.stepMeta.openFolder.summary', {
            path: pathSummary(step.params.path, t)
          })
        : ''
  },
  openDocument: {
    type: 'openDocument',
    labelKey: 'automations.stepType.openDocument',
    category: 'apps',
    icon: FileText,
    summary: (step, t) =>
      step.type === 'openDocument'
        ? t('automations.stepMeta.openDocument.summary', {
            path: pathSummary(step.params.path, t)
          })
        : ''
  },
  wait: {
    type: 'wait',
    labelKey: 'automations.stepType.wait',
    category: 'flow',
    icon: Clock3,
    summary: (step) => (step.type === 'wait' ? `${step.params.milliseconds} ms` : '')
  },
  askUser: {
    type: 'askUser',
    labelKey: 'automations.stepType.askUser',
    category: 'flow',
    icon: FileQuestion,
    summary: (step) => (step.type === 'askUser' ? String(step.params.title ?? '') : '')
  },
  notify: {
    type: 'notify',
    labelKey: 'automations.stepType.notify',
    category: 'flow',
    icon: Bell,
    summary: (step) =>
      step.type === 'notify'
        ? `${String(step.params.level ?? 'info')} · ${String(step.params.title ?? '')}`
        : ''
  },
  report: {
    type: 'report',
    labelKey: 'automations.stepType.report',
    category: 'flow',
    icon: FileSpreadsheet,
    summary: (step, t) =>
      step.type === 'report'
        ? `${step.params.format ?? 'json'} · ${pathSummary(step.params.outputPath, t)}`
        : ''
  }
}

/** Özetleyicileri varsayılan TR çevirmenle sarar; bileşenler kendi `t`'sini geçirir. */
export const STEP_META = Object.fromEntries(
  (Object.keys(RAW_STEP_META) as StepType[]).map((type) => {
    const meta = RAW_STEP_META[type]
    return [
      type,
      {
        ...meta,
        summary: (step: StepSummaryInput, t: TranslateFn = defaultTranslate) =>
          meta.summary(step, t)
      }
    ]
  })
) as Record<StepType, StepMeta>

export function summarizeFilter(
  filter: {
    extensions?: string[]
    namePattern?: string
    minSizeMB?: number
    maxSizeMB?: number
    modifiedAfter?: number
    modifiedBefore?: number
  },
  t: TranslateFn = defaultTranslate
): string {
  const parts: string[] = []
  if (filter.extensions?.length)
    parts.push(filter.extensions.map((item) => `.${item.replace(/^\./, '')}`).join(', '))
  if (filter.namePattern)
    parts.push(t('automations.stepMeta.filter.name', { pattern: filter.namePattern }))
  if (filter.minSizeMB !== undefined || filter.maxSizeMB !== undefined)
    parts.push(
      t('automations.stepMeta.filter.size', {
        min: filter.minSizeMB ?? 0,
        max: filter.maxSizeMB ?? '∞'
      })
    )
  if (filter.modifiedAfter !== undefined || filter.modifiedBefore !== undefined)
    parts.push(t('automations.stepMeta.filter.date'))
  return parts.join(' · ') || t('automations.stepMeta.filter.all')
}

export function getStepMeta(type: StepType): StepMeta {
  return STEP_META[type]
}

export function getStepSummary(step: AutomationStep, t: TranslateFn = defaultTranslate): string {
  const meta = STEP_META[step.type]
  return meta.summary(
    step as unknown as { type: StepType; params: Record<string, unknown>; id: string },
    t
  )
}

export const STEP_TYPES = Object.keys(STEP_META) as StepType[]
