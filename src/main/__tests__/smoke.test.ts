import { describe, expect, it } from 'vitest'
import { IPC } from '../../shared/ipc'

describe('IPC sabitleri', () => {
  it('appGetVersion kanalı string olmalı', () => {
    expect(typeof IPC.appGetVersion).toBe('string')
    expect(IPC.appGetVersion).toBe('app:getVersion')
  })
})
