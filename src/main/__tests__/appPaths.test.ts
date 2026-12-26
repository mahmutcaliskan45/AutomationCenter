import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { resolveMigrationsDir } from '../infra/appPaths'

describe('appPaths.resolveMigrationsDir', () => {
  it('paketlenmiş uygulamada resourcesPath/drizzle döner', () => {
    expect(resolveMigrationsDir({ isPackaged: true, resourcesPath: 'X' })).toBe(
      join('X', 'drizzle')
    )
  })

  it('geliştirmede cwd/drizzle döner', () => {
    expect(resolveMigrationsDir({ isPackaged: false, cwd: 'Y' })).toBe(join('Y', 'drizzle'))
  })

  it('Electron app yoksa varsayılan olarak cwd/drizzle kullanılır', () => {
    expect(resolveMigrationsDir()).toBe(join(process.cwd(), 'drizzle'))
  })
})
