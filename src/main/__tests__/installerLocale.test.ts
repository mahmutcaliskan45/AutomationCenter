import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ execFile: vi.fn() }))

vi.mock('child_process', () => ({
  execFile: mocks.execFile
}))

import {
  INSTALLER_REG_KEY,
  INSTALLER_REG_VALUE,
  mapInstallerLanguage,
  parseRegQueryOutput,
  readInstallerLanguage,
  resolveInitialLanguage,
  type LanguageSettingsStore
} from '../infra/installerLocale'

type ExecCallback = (error: Error | null, stdout: string, stderr: string) => void

const REG_HEADER = 'HKEY_CURRENT_USER\\Software\\AutomationCenter'

function regOutput(value: string): string {
  return `\r\n${REG_HEADER}\r\n    ${INSTALLER_REG_VALUE}    REG_SZ    ${value}\r\n\r\n`
}

function mockRegQuery(stdout: string, error: Error | null = null): void {
  mocks.execFile.mockImplementationOnce(
    (_file: string, _args: string[], _options: unknown, callback: ExecCallback): void => {
      callback(error, stdout, '')
    }
  )
}

describe('installerLocale — registry’den kurulum dili okuma', () => {
  beforeEach(() => {
    mocks.execFile.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reg query doğru argümanlarla, kabuksuz ve gizli pencereli çağrılır', async () => {
    mockRegQuery(regOutput('1055'))

    await readInstallerLanguage()

    expect(mocks.execFile).toHaveBeenCalledWith(
      'reg',
      ['query', INSTALLER_REG_KEY, '/v', INSTALLER_REG_VALUE],
      { windowsHide: true, shell: false },
      expect.any(Function)
    )
  })

  it.each([
    ['1055', 'tr'],
    ['1033', 'en'],
    ['2057', 'en']
  ])('registry değeri %s → %s', async (value, expected) => {
    mockRegQuery(regOutput(value))

    await expect(readInstallerLanguage()).resolves.toBe(expected)
  })

  it('bilinmeyen LCID (ör. 1031) → null', async () => {
    mockRegQuery(regOutput('1031'))

    await expect(readInstallerLanguage()).resolves.toBeNull()
  })

  it('değer boşsa ya da çıktıda değer satırı yoksa → null', async () => {
    mockRegQuery(regOutput('   '))
    await expect(readInstallerLanguage()).resolves.toBeNull()

    mockRegQuery(`\r\n${REG_HEADER}\r\n`)
    await expect(readInstallerLanguage()).resolves.toBeNull()
  })

  it('reg query hata verirse (anahtar yok) hata fırlatmaz → null', async () => {
    mockRegQuery('', new Error('ERROR: The system was unable to find the specified registry key'))

    await expect(readInstallerLanguage()).resolves.toBeNull()
  })

  it('enjekte edilen okuyucu kullanılabilir; okuyucu hata fırlatsa bile null döner', async () => {
    const reader = vi.fn(() => '2057')
    await expect(readInstallerLanguage(reader)).resolves.toBe('en')
    expect(reader).toHaveBeenCalledWith(INSTALLER_REG_KEY, INSTALLER_REG_VALUE)

    const failing = vi.fn(() => {
      throw new Error('boom')
    })
    await expect(readInstallerLanguage(failing)).resolves.toBeNull()
  })

  it('parseRegQueryOutput ve mapInstallerLanguage yardımcıları beklenen sonuçları verir', () => {
    expect(parseRegQueryOutput(regOutput('2057'), INSTALLER_REG_VALUE)).toBe('2057')
    expect(parseRegQueryOutput(regOutput('2057'), 'BaskaDeger')).toBeNull()
    expect(mapInstallerLanguage(' 1055 ')).toBe('tr')
    expect(mapInstallerLanguage(null)).toBeNull()
  })
})

describe('resolveInitialLanguage — ilk açılışta dil kararı', () => {
  function memoryStore(initial?: unknown): LanguageSettingsStore & { data: Map<string, unknown> } {
    const data = new Map<string, unknown>()
    if (initial !== undefined) data.set('language', initial)
    return {
      data,
      get: <T>(key: string) => data.get(key) as T | undefined,
      set: (key: string, value: unknown) => {
        data.set(key, value)
      }
    }
  }

  it('DB’de geçerli kayıt varsa onu kullanır; registry okunmaz ve DB’ye yazılmaz', async () => {
    const store = memoryStore('en')
    const readInstaller = vi.fn(async () => 'tr' as const)

    await expect(resolveInitialLanguage(store, readInstaller)).resolves.toEqual({
      language: 'en',
      source: 'settings'
    })
    expect(readInstaller).not.toHaveBeenCalled()
    expect(store.data.get('language')).toBe('en')
  })

  it('DB’de kayıt yoksa registry değerini kullanır ve DB’ye yazar', async () => {
    const store = memoryStore()

    await expect(resolveInitialLanguage(store, async () => 'en')).resolves.toEqual({
      language: 'en',
      source: 'installer'
    })
    expect(store.data.get('language')).toBe('en')
  })

  it('DB’de kayıt yok ve registry null ise varsayılan tr’yi DB’ye yazar', async () => {
    const store = memoryStore()

    await expect(resolveInitialLanguage(store, async () => null)).resolves.toEqual({
      language: 'tr',
      source: 'default'
    })
    expect(store.data.get('language')).toBe('tr')
  })

  it('DB’de geçersiz değer varsa registry’ye düşer ve sonucu DB’ye yazar', async () => {
    const store = memoryStore('de')

    await expect(resolveInitialLanguage(store, async () => 'tr')).resolves.toEqual({
      language: 'tr',
      source: 'installer'
    })
    expect(store.data.get('language')).toBe('tr')
  })
})
