import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { AutomationCenterApi } from '../../shared/types/api'

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: vi.fn() },
  ipcRenderer: {
    invoke: vi.fn(),
    on: vi.fn(),
    removeListener: vi.fn()
  }
}))

type PreloadModule = typeof import('../../preload/index')

describe('preload başlangıç dili argümanı', () => {
  let preload: PreloadModule

  beforeAll(async () => {
    vi.stubGlobal('window', {})
    preload = await import('../../preload/index')
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    [['--initial-language=en'], 'en'],
    [['--initial-language=tr'], 'tr'],
    [['--foo'], 'tr'],
    [[], 'tr'],
    [['--initial-language=de'], 'tr'],
    [['--initial-language='], 'tr'],
    [['--foo', '--initial-language=en', '--bar'], 'en']
  ] as Array<[string[], 'tr' | 'en']>)(`parseInitialLanguageArg(%j) → %s`, (argv, expected) => {
    expect(preload.parseInitialLanguageArg(argv)).toBe(expected)
  })

  it('api.app.getInitialLanguage argümansız ortamda tr döner', () => {
    const api = (window as unknown as { api: AutomationCenterApi }).api
    expect(api.app.getInitialLanguage()).toBe('tr')
  })
})
