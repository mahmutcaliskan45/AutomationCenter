import type { I18nKey, TranslationParams } from './i18n'
import type { AutomationStep, StepType } from './schemas/automation'

export type StepDefaultsTranslate = (key: I18nKey, params?: TranslationParams) => string

/**
 * "Adım ekle" dialogunun oluşturduğu yeni adımın varsayılan params'ı.
 * Dosya adı varsayılanları dil bazlıdır (TR: dosya_{n}, birlesik.pdf, rapor.json;
 * EN: file_{n}, merged.pdf, report.json). Kullanıcı değeri sonradan düzenlerse
 * serbest metne dönüşür ve artık çevrilmez.
 */
export function defaultStepParams(
  type: StepType,
  t: StepDefaultsTranslate
): Record<string, unknown> {
  switch (type) {
    case 'scanFolder':
      return { dir: '${sourceDir}', recursive: false }
    case 'moveFile':
      return { targetDir: '${targetDir}', overwrite: 'rename' }
    case 'copyFile':
      return { targetDir: '${targetDir}', overwrite: 'rename' }
    case 'renameFile':
      return { pattern: t('automations.addStep.defaults.renameFile.pattern') }
    case 'createFolder':
      return { path: '${targetDir}' }
    case 'filterFiles':
      return { filter: { extensions: [] } }
    case 'mergePdf':
      return { outputPath: t('automations.addStep.defaults.mergePdf.outputPath'), overwrite: false }
    case 'splitPdf':
      return { mode: 'everyPage', outputDir: '${targetDir}' }
    case 'launchApp':
      return { name: 'code', args: [] }
    case 'openFolder':
      return { path: '${targetDir}' }
    case 'openDocument':
      return { path: '${targetDir}' }
    case 'wait':
      return { milliseconds: 1000 }
    case 'askUser':
      return {
        title: t('automations.addStep.defaults.askUser.title'),
        message: t('automations.addStep.defaults.askUser.message')
      }
    case 'notify':
      return {
        title: t('automations.addStep.defaults.notify.title'),
        message: t('automations.addStep.defaults.notify.message'),
        level: 'info'
      }
    case 'report':
      return {
        outputPath: t('automations.addStep.defaults.report.outputPath'),
        format: 'json',
        includeSteps: true
      }
  }
}

export function defaultStep(type: StepType, id: string, t: StepDefaultsTranslate): AutomationStep {
  return { id, type, params: defaultStepParams(type, t) } as AutomationStep
}
