import type { AutomationDefinition } from './schemas/automation'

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
