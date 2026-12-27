import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { IPC } from '../../shared/ipc'
import type { AutomationCenterApi } from '../../shared/types/api'

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  on: vi.fn(),
  removeListener: vi.fn(),
  sendSync: vi.fn()
}))

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: vi.fn() },
  ipcRenderer: {
    invoke: mocks.invoke,
    on: mocks.on,
    removeListener: mocks.removeListener,
    sendSync: mocks.sendSync
  }
}))

type PreloadModule = typeof import('../../preload/index')
type CurrentLanguageModule = typeof import('../infra/currentLanguage')

describe('preload başlangıç dili (senkron IPC)', () => {
  let preload: PreloadModule
  let currentLanguage: CurrentLanguageModule

  beforeAll(async () => {
    vi.stubGlobal('window', {})
    preload = await import('../../preload/index')
    currentLanguage = await import('../infra/currentLanguage')
  })

  beforeEach(() => {
    mocks.sendSync.mockReset()
    currentLanguage.setCurrentLanguage('tr')
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['en', 'en'],
    ['tr', 'tr'],
    [undefined, 'tr'],
    ['de', 'tr']
  ] as Array<[unknown, 'tr' | 'en']>)(
    'sendSync %j döndüğünde getInitialLanguage → %s',
    (mainValue, expected) => {
      mocks.sendSync.mockReturnValue(mainValue)
      const api = (window as unknown as { api: AutomationCenterApi }).api

      expect(api.app.getInitialLanguage()).toBe(expected)
      expect(mocks.sendSync).toHaveBeenCalledWith(IPC.appGetInitialLanguageSync)
    }
  )

  it('sendSync hata fırlatırsa tr döner', () => {
    mocks.sendSync.mockImplementation(() => {
      throw new Error('kanal yok')
    })
    const api = (window as unknown as { api: AutomationCenterApi }).api

    expect(api.app.getInitialLanguage()).toBe('tr')
  })

  it('parseInitialLanguageArg kaldırıldı (ölü argüman okuma yok)', () => {
    expect('parseInitialLanguageArg' in preload).toBe(false)
  })

  it('setCurrentLanguage("en") sonrası sync handler "en" döndürüyor', () => {
    let listener: ((event: { returnValue?: unknown }) => void) | undefined
    const ipc = {
      on: vi.fn((channel: string, callback: (event: { returnValue?: unknown }) => void) => {
        if (channel === IPC.appGetInitialLanguageSync) listener = callback
      })
    }

    currentLanguage.registerCurrentLanguageIpc(ipc as never)
    expect(listener).toBeDefined()

    const trEvent: { returnValue?: unknown } = {}
    listener?.(trEvent)
    expect(trEvent.returnValue).toBe('tr')

    currentLanguage.setCurrentLanguage('en')
    const enEvent: { returnValue?: unknown } = {}
    listener?.(enEvent)
    expect(enEvent.returnValue).toBe('en')
  })
})
