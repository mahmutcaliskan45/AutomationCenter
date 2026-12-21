import { Dialog, DialogBody, DialogHeader, DialogTitle } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import type { AutomationStep, StepType } from '../../../../shared/schemas/automation'
import { STEP_TYPES, STEP_META } from './stepMeta'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (step: AutomationStep) => void
}

function defaults(type: StepType): AutomationStep {
  const id = `${type}-${crypto.randomUUID().slice(0, 8)}`
  switch (type) {
    case 'scanFolder':
      return { id, type, params: { dir: '${sourceDir}', recursive: false } }
    case 'moveFile':
      return { id, type, params: { targetDir: '${targetDir}', overwrite: 'rename' } }
    case 'copyFile':
      return { id, type, params: { targetDir: '${targetDir}', overwrite: 'rename' } }
    case 'renameFile':
      return { id, type, params: { pattern: 'dosya_{n}' } }
    case 'createFolder':
      return { id, type, params: { path: '${targetDir}' } }
    case 'filterFiles':
      return { id, type, params: { filter: { extensions: [] } } }
    case 'mergePdf':
      return { id, type, params: { outputPath: '${targetDir}\birlesik.pdf', overwrite: false } }
    case 'splitPdf':
      return { id, type, params: { mode: 'everyPage', outputDir: '${targetDir}' } }
    case 'launchApp':
      return { id, type, params: { name: 'code', args: [] } }
    case 'openFolder':
      return { id, type, params: { path: '${targetDir}' } }
    case 'openDocument':
      return { id, type, params: { path: '${targetDir}' } }
    case 'wait':
      return { id, type, params: { milliseconds: 1000 } }
    case 'askUser':
      return { id, type, params: { title: 'Devam?', message: 'İşleme devam edilsin mi?' } }
    case 'notify':
      return {
        id,
        type,
        params: { title: 'Bildirim', message: 'İşlem tamamlandı.', level: 'info' }
      }
    case 'report':
      return {
        id,
        type,
        params: { outputPath: '${targetDir}\rapor.json', format: 'json', includeSteps: true }
      }
  }
}

export function AddStepDialog({ open, onOpenChange, onAdd }: Props): React.JSX.Element {
  const categories = ['Dosya', 'PDF', 'Uygulama/Çalışma', 'Akış'] as const
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader onClose={() => onOpenChange(false)}>
        <DialogTitle>Adım ekle</DialogTitle>
      </DialogHeader>
      <DialogBody className="space-y-5">
        {categories.map((category) => (
          <section key={category} className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground">{category}</h3>
            <div className="grid gap-2 md:grid-cols-2">
              {STEP_TYPES.filter((type) => STEP_META[type].category === category).map((type) => {
                const meta = STEP_META[type]
                const Icon = meta.icon
                return (
                  <Button
                    key={type}
                    type="button"
                    variant="outline"
                    className="h-auto justify-start gap-3 py-3"
                    onClick={() => {
                      onAdd(defaults(type))
                      onOpenChange(false)
                    }}
                  >
                    <Icon />
                    <span>{meta.label}</span>
                  </Button>
                )
              })}
            </div>
          </section>
        ))}
      </DialogBody>
    </Dialog>
  )
}
