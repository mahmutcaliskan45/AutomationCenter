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
import type { AutomationStep, StepType } from '../../../../shared/schemas/automation'

export interface StepMeta {
  type: StepType
  label: string
  category: 'Dosya' | 'PDF' | 'Uygulama/Çalışma' | 'Akış'
  icon: LucideIcon
  summary: (step: { type: StepType; params: Record<string, unknown>; id: string }) => string
}

const pathSummary = (value: unknown): string =>
  typeof value === 'string' && value ? value : 'Yol seçilmedi'

export const STEP_META: Record<StepType, StepMeta> = {
  scanFolder: {
    type: 'scanFolder',
    label: 'Klasör Tara',
    category: 'Dosya',
    icon: Files,
    summary: (step) =>
      step.type === 'scanFolder'
        ? `Tara: ${pathSummary(step.params.dir)}${step.params.recursive ? ' · Alt klasörler dahil' : ''}`
        : ''
  },
  moveFile: {
    type: 'moveFile',
    label: 'Dosya Taşı',
    category: 'Dosya',
    icon: FolderInput,
    summary: (step) =>
      step.type === 'moveFile'
        ? `Taşı: ${pathSummary(step.params.targetDir)} · ${step.params.overwrite ?? 'rename'}`
        : ''
  },
  copyFile: {
    type: 'copyFile',
    label: 'Dosya Kopyala',
    category: 'Dosya',
    icon: Copy,
    summary: (step) =>
      step.type === 'copyFile'
        ? `Kopyala: ${pathSummary(step.params.targetDir)} · ${step.params.overwrite ?? 'rename'}`
        : ''
  },
  renameFile: {
    type: 'renameFile',
    label: 'Dosya Yeniden Adlandır',
    category: 'Dosya',
    icon: Tag,
    summary: (step) => (step.type === 'renameFile' ? `Desen: ${step.params.pattern}` : '')
  },
  createFolder: {
    type: 'createFolder',
    label: 'Klasör Oluştur',
    category: 'Dosya',
    icon: FolderOpen,
    summary: (step) =>
      step.type === 'createFolder' ? `Oluştur: ${pathSummary(step.params.path)}` : ''
  },
  filterFiles: {
    type: 'filterFiles',
    label: 'Dosyaları Filtrele',
    category: 'Dosya',
    icon: Filter,
    summary: (step) =>
      step.type === 'filterFiles'
        ? summarizeFilter((step.params.filter as Parameters<typeof summarizeFilter>[0]) ?? {})
        : ''
  },
  mergePdf: {
    type: 'mergePdf',
    label: 'PDF Birleştir',
    category: 'PDF',
    icon: Merge,
    summary: (step) =>
      step.type === 'mergePdf' ? `Çıktı: ${pathSummary(step.params.outputPath)}` : ''
  },
  splitPdf: {
    type: 'splitPdf',
    label: 'PDF Böl',
    category: 'PDF',
    icon: Split,
    summary: (step) =>
      step.type === 'splitPdf'
        ? `${step.params.mode === 'everyPage' ? 'Her sayfa ayrı' : 'Aralıklarla böl'} · ${pathSummary(step.params.outputDir)}`
        : ''
  },
  launchApp: {
    type: 'launchApp',
    label: 'Uygulama Başlat',
    category: 'Uygulama/Çalışma',
    icon: Play,
    summary: (step) =>
      step.type === 'launchApp'
        ? `Başlat: ${String(step.params.name ?? '')}${Array.isArray(step.params.args) && step.params.args.length ? ` · ${step.params.args.map(String).join(' ')}` : ''}`
        : ''
  },
  openFolder: {
    type: 'openFolder',
    label: 'Klasör Aç',
    category: 'Uygulama/Çalışma',
    icon: FolderOpen,
    summary: (step) => (step.type === 'openFolder' ? `Aç: ${pathSummary(step.params.path)}` : '')
  },
  openDocument: {
    type: 'openDocument',
    label: 'Belge Aç',
    category: 'Uygulama/Çalışma',
    icon: FileText,
    summary: (step) => (step.type === 'openDocument' ? `Aç: ${pathSummary(step.params.path)}` : '')
  },
  wait: {
    type: 'wait',
    label: 'Bekle',
    category: 'Akış',
    icon: Clock3,
    summary: (step) => (step.type === 'wait' ? `${step.params.milliseconds} ms` : '')
  },
  askUser: {
    type: 'askUser',
    label: 'Kullanıcıya Sor',
    category: 'Akış',
    icon: FileQuestion,
    summary: (step) => (step.type === 'askUser' ? String(step.params.title ?? '') : '')
  },
  notify: {
    type: 'notify',
    label: 'Bildirim',
    category: 'Akış',
    icon: Bell,
    summary: (step) =>
      step.type === 'notify'
        ? `${String(step.params.level ?? 'info')} · ${String(step.params.title ?? '')}`
        : ''
  },
  report: {
    type: 'report',
    label: 'Rapor Oluştur',
    category: 'Akış',
    icon: FileSpreadsheet,
    summary: (step) =>
      step.type === 'report'
        ? `${step.params.format ?? 'json'} · ${pathSummary(step.params.outputPath)}`
        : ''
  }
}

export function summarizeFilter(filter: {
  extensions?: string[]
  namePattern?: string
  minSizeMB?: number
  maxSizeMB?: number
  modifiedAfter?: number
  modifiedBefore?: number
}): string {
  const parts: string[] = []
  if (filter.extensions?.length)
    parts.push(filter.extensions.map((item) => `.${item.replace(/^\./, '')}`).join(', '))
  if (filter.namePattern) parts.push(`Ad: ${filter.namePattern}`)
  if (filter.minSizeMB !== undefined || filter.maxSizeMB !== undefined)
    parts.push(`Boyut: ${filter.minSizeMB ?? 0}-${filter.maxSizeMB ?? '∞'} MB`)
  if (filter.modifiedAfter !== undefined || filter.modifiedBefore !== undefined)
    parts.push('Tarih filtresi')
  return parts.join(' · ') || 'Tüm dosyalar'
}

export function getStepMeta(type: StepType): StepMeta {
  return STEP_META[type]
}

export function getStepSummary(step: AutomationStep): string {
  const meta = STEP_META[step.type]
  return meta.summary(
    step as unknown as { type: StepType; params: Record<string, unknown>; id: string }
  )
}

export const STEP_TYPES = Object.keys(STEP_META) as StepType[]
