import { tmpdir } from 'os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import log from 'electron-log/main'
import { IPC } from '../../shared/ipc'
import type { SettingsSetResult } from '../../shared/types/api'
import { createDb, type DbHandle } from '../db/client'
import { getCurrentLanguage, setCurrentLanguage } from '../infra/currentLanguage'
import { logger } from '../infra/logger'
import { registerSettingsIpc } from '../ipc/settings.ipc'

const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  getDb: vi.fn()
}))

vi.mock('electron', () => ({
  ipcMain: { handle: mocks.handle },
  app: { isPackaged: false, getPath: () => tmpdir() }
}))
vi.mock('electron-log/main', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
}))
vi.mock('../db/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/client')>()
  return { ...actual, getDb: mocks.getDb }
})

type Handler = (...args: unknown[]) => unknown

function registeredHandler(channel: string): Handler {
  const call = mocks.handle.mock.calls.find((entry) => entry[0] === channel)
  if (!call) throw new Error(`Handler kayıtlı değil: ${channel}`)
  return call[1] as Handler
}

describe('settings ipc — logLevel runtime uygulaması', () => {
  let handle: DbHandle
  let setSetting: (...args: unknown[]) => unknown
  let getSetting: (...args: unknown[]) => unknown

  beforeEach(() => {
    mocks.handle.mockReset()
    handle = createDb(':memory:')
    mocks.getDb.mockReturnValue(handle.db)
    registerSettingsIpc()
    setSetting = registeredHandler(IPC.settingsSet)
    getSetting = registeredHandler(IPC.settingsGet)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    logger.setLevel('info')
    handle.close()
  })

  it('logLevel kaydedilince logger.setLevel çağrılır ve değer DB’ye yazılır', () => {
    const setLevelSpy = vi.spyOn(logger, 'setLevel')
    const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {})

    const result = setSetting(undefined, 'logLevel', 'debug')

    expect(result).toEqual({ ok: true })
    expect(setLevelSpy).toHaveBeenCalledTimes(1)
    expect(setLevelSpy).toHaveBeenCalledWith('debug')
    expect(infoSpy).toHaveBeenCalled()
    expect(getSetting(undefined, 'logLevel')).toBe('debug')
  })

  it('geçersiz logLevel reddedilir; setLevel çağrılmaz ve ayar yazılmaz', () => {
    const setLevelSpy = vi.spyOn(logger, 'setLevel')

    const result = setSetting(undefined, 'logLevel', 'trace') as SettingsSetResult

    expect(result.ok).toBe(false)
    expect(setLevelSpy).not.toHaveBeenCalled()
    expect(getSetting(undefined, 'logLevel')).toBeUndefined()
  })

  it('logLevel dışındaki ayarlar logger.setLevel çağırmaz', () => {
    const setLevelSpy = vi.spyOn(logger, 'setLevel')

    expect(setSetting(undefined, 'trashRetentionDays', 30)).toEqual({ ok: true })
    expect(setSetting(undefined, 'theme', 'dark')).toEqual({ ok: true })

    expect(setLevelSpy).not.toHaveBeenCalled()
    expect(getSetting(undefined, 'trashRetentionDays')).toBe(30)
    expect(getSetting(undefined, 'theme')).toBe('dark')
  })

  it('language kaydedilince DB’ye yazılır ve sender’a settings:language-changed yayınlanır', () => {
    const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {})
    const send = vi.fn()
    const event = { sender: { send } }

    const result = setSetting(event, 'language', 'en')

    expect(result).toEqual({ ok: true })
    expect(getSetting(undefined, 'language')).toBe('en')
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(IPC.settingsLanguageChanged, { language: 'en' })
    expect(getCurrentLanguage()).toBe('en')
    expect(infoSpy).toHaveBeenCalled()
    setCurrentLanguage('tr')
  })

  it('geçersiz language reddedilir; yayın yapılmaz ve ayar yazılmaz', () => {
    const send = vi.fn()
    const event = { sender: { send } }

    setCurrentLanguage('tr')
    const result = setSetting(event, 'language', 'de') as SettingsSetResult

    expect(result.ok).toBe(false)
    expect(getCurrentLanguage()).toBe('tr')
    expect(send).not.toHaveBeenCalled()
    expect(getSetting(undefined, 'language')).toBeUndefined()
  })

  it('logger.setLevel hata fırlatsa bile ayar kaydı başarılı döner ve hata loglanır', () => {
    const setLevelSpy = vi.spyOn(logger, 'setLevel').mockImplementationOnce(() => {
      throw new Error('logger patladı')
    })

    const result = setSetting(undefined, 'logLevel', 'warn')

    expect(result).toEqual({ ok: true })
    expect(setLevelSpy).toHaveBeenCalledWith('warn')
    expect(getSetting(undefined, 'logLevel')).toBe('warn')
    expect(vi.mocked(log.error)).toHaveBeenCalled()
  })
})
