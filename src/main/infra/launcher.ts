import { execFile as nodeExecFile, spawn as nodeSpawn, type ChildProcess } from 'child_process'
import { existsSync as nodeExistsSync } from 'fs'
import { homedir } from 'os'
import { join, resolve } from 'path'
import { shell } from 'electron'

export interface AppCheckResult {
  found: boolean
  resolvedPath?: string
}

export interface Launcher {
  checkAppInstalled: (nameOrPath: string) => Promise<AppCheckResult>
  launchApp: (resolvedPath: string, args?: string[]) => Promise<void>
  openFolder: (path: string) => Promise<void>
  openDocument: (path: string) => Promise<void>
  openUrl: (url: string) => Promise<void>
  openTerminal: (cwd?: string) => Promise<void>
}

interface LauncherDeps {
  existsSync: (path: string) => boolean
  execFile: typeof nodeExecFile
  spawn: typeof nodeSpawn
  openPath: (path: string) => Promise<string>
  openExternal: (url: string) => Promise<void>
  env: NodeJS.ProcessEnv
  platform: NodeJS.Platform
}

const defaultDeps: LauncherDeps = {
  existsSync: nodeExistsSync,
  execFile: nodeExecFile,
  spawn: nodeSpawn,
  openPath: (path) => shell.openPath(path),
  openExternal: (url) => shell.openExternal(url),
  env: process.env,
  platform: process.platform
}

function knownAppPaths(name: string, env: NodeJS.ProcessEnv): string[] {
  const key = name.toLowerCase().replace(/\.exe$/i, '')
  const programFiles = env.ProgramFiles ?? 'C:\\Program Files'
  const local = env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local')
  const systemRoot = env.SystemRoot ?? 'C:\\Windows'
  const candidates: Record<string, string[]> = {
    code: [
      join(programFiles, 'Microsoft VS Code', 'Code.exe'),
      join(local, 'Programs', 'Microsoft VS Code', 'Code.exe')
    ],
    notepad: [join(systemRoot, 'System32', 'notepad.exe')],
    wt: [join(local, 'Microsoft', 'WindowsApps', 'wt.exe')],
    cmd: [join(systemRoot, 'System32', 'cmd.exe')]
  }
  return candidates[key] ?? []
}

function firstOutputLine(stdout: string): string | undefined {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean)
}

function spawnDetached(
  spawn: typeof nodeSpawn,
  executable: string,
  args: string[],
  cwd?: string
): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    let child: ChildProcess
    try {
      child = spawn(executable, args, {
        cwd,
        shell: false,
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      })
    } catch (error) {
      reject(error)
      return
    }
    child.once('error', reject)
    child.once('spawn', () => {
      child.removeListener('error', reject)
      child.unref()
      resolvePromise()
    })
  })
}

export function createLauncher(overrides: Partial<LauncherDeps> = {}): Launcher {
  const deps = { ...defaultDeps, ...overrides }

  async function checkAppInstalled(nameOrPath: string): Promise<AppCheckResult> {
    const value = nameOrPath.trim()
    if (!value) return { found: false }

    if (/[\\/]/.test(value) || /^[A-Za-z]:/.test(value)) {
      const absolute = resolve(value)
      return deps.existsSync(absolute) ? { found: true, resolvedPath: absolute } : { found: false }
    }

    for (const candidate of knownAppPaths(value, deps.env)) {
      if (deps.existsSync(candidate)) return { found: true, resolvedPath: candidate }
    }

    const executable = deps.platform === 'win32' ? 'where.exe' : 'which'
    const foundPath = await new Promise<string | undefined>((resolvePromise) => {
      deps.execFile(executable, [value], { windowsHide: true, shell: false }, (error, stdout) => {
        resolvePromise(error ? undefined : firstOutputLine(stdout))
      })
    })
    return foundPath ? { found: true, resolvedPath: foundPath } : { found: false }
  }

  async function launchApp(resolvedPath: string, args: string[] = []): Promise<void> {
    const extension = resolvedPath.toLowerCase().slice(resolvedPath.lastIndexOf('.'))
    if (deps.platform === 'win32' && ['.lnk', '.cmd', '.bat'].includes(extension)) {
      if (args.length > 0) throw new Error('Argümanlar yalnızca exe uygulamaları için desteklenir')
      const error = await deps.openPath(resolvedPath)
      if (error) throw new Error(error)
      return
    }
    await spawnDetached(deps.spawn, resolvedPath, args)
  }

  async function openPath(path: string): Promise<void> {
    const error = await deps.openPath(path)
    if (error) throw new Error(error)
  }

  async function openUrl(url: string): Promise<void> {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Yalnızca http:// ve https:// adresleri açılabilir')
    }
    await deps.openExternal(parsed.toString())
  }

  async function openTerminal(cwd?: string): Promise<void> {
    const terminal = await checkAppInstalled('wt.exe')
    if (terminal.found && terminal.resolvedPath) {
      await spawnDetached(deps.spawn, terminal.resolvedPath, cwd ? ['-d', cwd] : [])
      return
    }

    const commandPrompt = await checkAppInstalled('cmd.exe')
    if (!commandPrompt.found || !commandPrompt.resolvedPath) {
      throw new Error('Windows Terminal ve Komut İstemi bulunamadı')
    }
    await spawnDetached(deps.spawn, commandPrompt.resolvedPath, [], cwd)
  }

  return {
    checkAppInstalled,
    launchApp,
    openFolder: openPath,
    openDocument: openPath,
    openUrl,
    openTerminal
  }
}

export const launcher = createLauncher()
