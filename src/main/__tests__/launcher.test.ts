import { EventEmitter } from 'events'
import { execFile as nodeExecFile, spawn as nodeSpawn } from 'child_process'
import { describe, expect, it, vi } from 'vitest'
import { createLauncher } from '../infra/launcher'

const stubExecFile = (stdout: string, failure = false): typeof nodeExecFile =>
  vi.fn(
    (
      _file: string,
      _args: string[],
      _options: unknown,
      callback: (error: Error | null, stdout: string) => void
    ) => {
      callback(failure ? new Error('not found') : null, stdout)
    }
  ) as unknown as typeof nodeExecFile

describe('launcher app discovery', () => {
  it('resolves an explicit executable path using existsSync', async () => {
    const existsSync = vi.fn((path: string) => path === 'C:\\Apps\\editor.exe')
    const execFile = stubExecFile('')
    const launcher = createLauncher({ existsSync, execFile, platform: 'win32' })

    await expect(launcher.checkAppInstalled('C:\\Apps\\editor.exe')).resolves.toEqual({
      found: true,
      resolvedPath: 'C:\\Apps\\editor.exe'
    })
    expect(execFile).not.toHaveBeenCalled()
  })

  it('uses where.exe without a shell to resolve an app on PATH', async () => {
    const execFile = stubExecFile('C:\\FakePath\\editor.exe\r\n')
    const launcher = createLauncher({ existsSync: () => false, execFile, platform: 'win32' })

    await expect(launcher.checkAppInstalled('editor')).resolves.toEqual({
      found: true,
      resolvedPath: 'C:\\FakePath\\editor.exe'
    })
    expect(execFile).toHaveBeenCalledWith(
      'where.exe',
      ['editor'],
      { windowsHide: true, shell: false },
      expect.any(Function)
    )
  })

  it('returns missing when where.exe cannot resolve the app', async () => {
    const execFile = stubExecFile('', true)
    const launcher = createLauncher({ existsSync: () => false, execFile, platform: 'win32' })
    await expect(launcher.checkAppInstalled('not-installed')).resolves.toEqual({ found: false })
  })

  it('starts an app with shell:false and detached stdio', async () => {
    const child = new EventEmitter() as ReturnType<typeof nodeSpawn>
    child.unref = vi.fn()
    const spawn = vi.fn(() => {
      queueMicrotask(() => child.emit('spawn'))
      return child
    }) as unknown as typeof nodeSpawn
    const launcher = createLauncher({ spawn, platform: 'win32' })

    await launcher.launchApp('C:\\Apps\\editor.exe', ['--new-window'])

    expect(spawn).toHaveBeenCalledWith(
      'C:\\Apps\\editor.exe',
      ['--new-window'],
      expect.objectContaining({ shell: false, detached: true, stdio: 'ignore' })
    )
    expect(child.unref).toHaveBeenCalledOnce()
  })

  it('rejects non-http external URLs', async () => {
    const openExternal = vi.fn(async () => undefined)
    const launcher = createLauncher({ openExternal })

    await expect(launcher.openUrl('file:///C:/Windows')).rejects.toThrow(/http/)
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('checks known common application paths before PATH lookup', async () => {
    const execFile = stubExecFile('')
    const launcher = createLauncher({
      existsSync: (path) => path === 'C:\\Program Files\\Microsoft VS Code\\Code.exe',
      execFile,
      platform: 'win32',
      env: { ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\Test\\AppData\\Local' }
    })

    await expect(launcher.checkAppInstalled('code')).resolves.toMatchObject({
      found: true,
      resolvedPath: 'C:\\Program Files\\Microsoft VS Code\\Code.exe'
    })
    expect(execFile).not.toHaveBeenCalled()
  })
})
