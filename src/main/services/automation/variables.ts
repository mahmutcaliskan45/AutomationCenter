import { basename, extname } from 'path'
import type { FileEntry } from '../../../shared/schemas/fileOperations'

export type AutomationVariables = Record<string, string>

export function interpolate(
  template: string,
  vars: AutomationVariables,
  warnings: string[] = []
): string {
  const expand = (value: string, resolving: Set<string>, depth: number): string => {
    if (depth > 10) return value
    return value.replace(/\$\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (match, key: string) => {
      const replacement = vars[key]
      if (replacement === undefined) {
        warnings.push(`Bilinmeyen değişken: ${key}`)
        return match
      }
      if (resolving.has(key)) {
        warnings.push(`Döngüsel değişken başvurusu: ${key}`)
        return match
      }
      return expand(replacement, new Set([...resolving, key]), depth + 1)
    })
  }
  return expand(template, new Set(), 0)
}

export function createRunVariables(
  runId: string,
  userVars: AutomationVariables = {},
  now = new Date()
): AutomationVariables {
  const values: AutomationVariables = {
    sourceDir: userVars.sourceDir ?? '',
    targetDir: '',
    fileName: '',
    fileExt: '',
    filePath: '',
    fileSizeMB: '',
    date: now.toISOString().slice(0, 10),
    time: `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`,
    runId
  }
  return { ...values, ...userVars }
}

export function variablesForFile(
  vars: AutomationVariables,
  file: FileEntry,
  targetDir?: string
): AutomationVariables {
  const extension = file.isDirectory ? '' : extname(file.name).replace(/^\./, '').toLowerCase()
  return {
    ...vars,
    sourceDir:
      vars.sourceDir ||
      file.path
        .slice(0, Math.max(0, file.path.length - basename(file.path).length))
        .replace(/[\\/]$/, ''),
    targetDir: targetDir ?? vars.targetDir,
    fileName: file.isDirectory ? basename(file.name) : basename(file.name, extname(file.name)),
    fileExt: extension,
    filePath: file.path,
    fileSizeMB: (file.size / (1024 * 1024)).toFixed(2)
  }
}
