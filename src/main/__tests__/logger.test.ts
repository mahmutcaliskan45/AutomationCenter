import { afterEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../infra/logger'

describe('logger — Electron ana süreci yokken konsol yedeği', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    logger.setLevel('info')
  })

  it('initialize güvenli tamamlanır ve info console.log yedeğini kullanır', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    await expect(logger.initialize()).resolves.toBeUndefined()
    logger.info('mesaj', { a: 1 })
    expect(logSpy).toHaveBeenCalledWith('mesaj {"a":1}')
  })

  it('hata nesnesi yığın iziyle biçimlenir', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    logger.error('patladı', new Error('boom'))
    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(String(errorSpy.mock.calls[0][0])).toContain('boom')
  })

  it('setLevel geçersiz seviyeyi yok sayar, geçerli seviyeyi saklar', () => {
    logger.setLevel('debug')
    expect(logger.getLevel()).toBe('debug')
    logger.setLevel('geçersiz' as never)
    expect(logger.getLevel()).toBe('debug')
  })
})
