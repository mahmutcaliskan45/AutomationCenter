import { t as translate, type I18nKey } from './i18n'
import type { AutomationDefinition } from './schemas/automation'
import type { Language } from './schemas/settings'

export interface AutomationTemplate {
  key: string
  name: string
  category: string
  description: string
  definition: AutomationDefinition
}

export const AUTOMATION_TEMPLATES: AutomationTemplate[] = [
  {
    key: 'downloads-organize',
    name: 'İndirilenler Klasörünü Düzenle',
    category: 'Dosya',
    description: 'İndirilenlerden PDF dosyalarını ayrı bir klasöre taşır.',
    definition: {
      name: 'İndirilenler Klasörünü Düzenle',
      description: 'İndirilenler klasöründeki PDF dosyalarını düzenler.',
      variables: { sourceDir: '', targetDir: '' },
      steps: [
        {
          id: 'scan-downloads',
          type: 'scanFolder',
          params: { dir: '${sourceDir}', recursive: false }
        },
        { id: 'filter-pdfs', type: 'filterFiles', params: { filter: { extensions: ['pdf'] } } },
        {
          id: 'move-pdfs',
          type: 'moveFile',
          params: { targetDir: '${targetDir}\\PDF', overwrite: 'rename' }
        },
        { id: 'open-pdf-folder', type: 'openFolder', params: { path: '${targetDir}\\PDF' } }
      ]
    }
  },
  {
    key: 'merge-pdfs',
    name: "PDF'leri Birleştir",
    category: 'PDF',
    description: 'Bir klasördeki PDF dosyalarını tarar, birleştirir ve raporlar.',
    definition: {
      name: "PDF'leri Birleştir",
      description: 'PDF dosyalarını tek bir belgede birleştirir.',
      variables: { sourceDir: '', targetDir: '' },
      steps: [
        { id: 'scan-pdfs', type: 'scanFolder', params: { dir: '${sourceDir}', recursive: false } },
        { id: 'filter-pdfs', type: 'filterFiles', params: { filter: { extensions: ['pdf'] } } },
        {
          id: 'merge-pdfs',
          type: 'mergePdf',
          params: { outputPath: '${targetDir}\\birlesik.pdf', overwrite: false }
        },
        {
          id: 'write-report',
          type: 'report',
          params: { outputPath: '${targetDir}\\rapor.json', format: 'json', includeSteps: true }
        }
      ]
    }
  },
  {
    key: 'daily-backup',
    name: 'Günlük Yedek',
    category: 'Dosya',
    description: 'Kaynak klasörü tarihli bir yedek klasörüne kopyalar.',
    definition: {
      name: 'Günlük Yedek',
      description: 'Kaynak klasörü tarihli yedek klasörüne kopyalar.',
      variables: { sourceDir: '', targetDir: '' },
      steps: [
        {
          id: 'scan-backup-source',
          type: 'scanFolder',
          params: { dir: '${sourceDir}', recursive: true }
        },
        {
          id: 'copy-backup',
          type: 'copyFile',
          params: {
            targetDir: '${targetDir}\\yedek-${date}',
            overwrite: 'rename',
            preserveTimestamps: true
          }
        },
        {
          id: 'write-backup-report',
          type: 'report',
          params: {
            outputPath: '${targetDir}\\yedek-${date}\\rapor.txt',
            format: 'txt',
            includeSteps: true
          }
        }
      ]
    }
  },
  {
    key: 'project-ready',
    name: 'Yazılım Projesi Hazırla',
    category: 'Çalışma',
    description: 'Proje klasörünü açar, VS Code ile başlatır ve dokümanlara hazır olur.',
    definition: {
      name: 'Yazılım Projesi Hazırla',
      description: 'Bir proje klasörünü açar ve geliştirme ortamını hazırlar.',
      variables: { projectDir: '' },
      steps: [
        { id: 'open-project', type: 'openFolder', params: { path: '${projectDir}' } },
        {
          id: 'launch-vscode',
          type: 'launchApp',
          params: { name: 'code', path: 'code.exe', args: ['${projectDir}'] }
        },
        {
          id: 'notify-ready',
          type: 'notify',
          params: { title: 'Proje hazır', message: 'Geliştirme ortamı açıldı.', level: 'info' }
        }
      ]
    }
  }
]

export function cloneTemplateDefinition(
  template: AutomationTemplate,
  newId: string
): AutomationDefinition {
  return JSON.parse(JSON.stringify({ ...template.definition, id: newId })) as AutomationDefinition
}

/**
 * Şablon adımlarındaki çevrilebilir param alanları: şablon anahtarı → adım kimliği →
 * param adı → i18n anahtarı. Yukarıdaki tanımlar TR varsayılanlardır (DB seed ve
 * eski kayıtlar için); `fromTemplate` kopyayı oluştururken bu alanları aktif dile
 * göre çözer. Kullanıcı adımı sonradan düzenlerse değer serbest metne dönüşür ve
 * artık çevrilmez.
 */
const TEMPLATE_PARAM_KEYS: Record<string, Record<string, Record<string, I18nKey>>> = {
  'merge-pdfs': {
    'merge-pdfs': {
      outputPath: 'templates.mergePdfs.steps.merge-pdfs.params.outputPath'
    },
    'write-report': {
      outputPath: 'templates.mergePdfs.steps.write-report.params.outputPath'
    }
  },
  'daily-backup': {
    'copy-backup': {
      targetDir: 'templates.dailyBackup.steps.copy-backup.params.targetDir'
    },
    'write-backup-report': {
      outputPath: 'templates.dailyBackup.steps.write-backup-report.params.outputPath'
    }
  },
  'project-ready': {
    'notify-ready': {
      title: 'templates.projectReady.steps.notify-ready.params.title',
      message: 'templates.projectReady.steps.notify-ready.params.message'
    }
  }
}

/** Şablon anahtarının adım param i18n anahtarlarını döndürür (yoksa undefined). */
export function templateParamKeys(
  templateKey: string
): Record<string, Record<string, I18nKey>> | undefined {
  return TEMPLATE_PARAM_KEYS[templateKey]
}

/** Şablon kopyasının ad/açıklaması için i18n anahtarları (şablon kartıyla aynı). */
const TEMPLATE_TEXT_KEYS: Record<string, { name: I18nKey; description: I18nKey }> = {
  'downloads-organize': {
    name: 'templates.downloadsOrganize.name',
    description: 'templates.downloadsOrganize.description'
  },
  'merge-pdfs': {
    name: 'templates.mergePdfs.name',
    description: 'templates.mergePdfs.description'
  },
  'daily-backup': {
    name: 'templates.dailyBackup.name',
    description: 'templates.dailyBackup.description'
  },
  'project-ready': {
    name: 'templates.projectReady.name',
    description: 'templates.projectReady.description'
  }
}

/**
 * Şablondan verilen dil için bağımsız bir tanım üretir: ad/açıklama ve adım
 * param'larındaki çevrilebilir metinler (dosya adları, bildirim başlığı/mesajı)
 * o dildeki i18n değerleriyle doldurulur. Kaynak şablon tanımı değiştirilmez.
 */
export function fromTemplate(
  templateKey: string,
  newId: string,
  language: Language = 'tr'
): AutomationDefinition {
  const template = AUTOMATION_TEMPLATES.find((item) => item.key === templateKey)
  if (!template) throw new Error(`Bilinmeyen şablon: ${templateKey}`)
  const clone = cloneTemplateDefinition(template, newId)
  const textKeys = TEMPLATE_TEXT_KEYS[templateKey]
  if (textKeys) {
    // Kopyanın adı/açıklaması o anki dilin gösterimiyle kaydedilir (kabul edilen davranış).
    clone.name = translate(textKeys.name, undefined, language)
    clone.description = translate(textKeys.description, undefined, language)
  }
  const stepKeys = TEMPLATE_PARAM_KEYS[templateKey]
  if (stepKeys) {
    for (const step of clone.steps) {
      const fields = stepKeys[step.id]
      if (!fields) continue
      const params = step.params as Record<string, unknown>
      for (const [field, key] of Object.entries(fields)) {
        params[field] = translate(key, undefined, language)
      }
    }
  }
  return clone
}
