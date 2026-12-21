import { existsSync, mkdtempSync, rmdirSync, rmSync, symlinkSync } from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PathGuardError, type PathGuardErrorCode } from '../infra/errors'
import {
  assertAllowed,
  assertAllowedMany,
  configurePathGuard,
  isAllowed,
  resetPathGuard
} from '../infra/pathGuard'

const HOME = 'C:\\Users\\yay35'

function expectCode(fn: () => void, code: PathGuardErrorCode): void {
  let caught: unknown
  try {
    fn()
  } catch (error) {
    caught = error
  }
  expect(caught).toBeInstanceOf(PathGuardError)
  expect((caught as PathGuardError).code).toBe(code)
}

describe('pathGuard', () => {
  beforeEach(() => {
    configurePathGuard({ homeDir: HOME, systemDrive: 'C:' })
  })

  afterEach(() => {
    resetPathGuard()
  })

  it('C:\\Windows\\System32\\foo → FORBIDDEN_PATH', () => {
    expectCode(() => assertAllowed('C:\\Windows\\System32\\foo'), 'FORBIDDEN_PATH')
  })

  it('C:\\Users\\yay35\\test.txt → izinli (homedir altı)', () => {
    expect(isAllowed('C:\\Users\\yay35\\test.txt')).toBe(true)
    expect(() => assertAllowed('C:\\Users\\yay35\\test.txt')).not.toThrow()
  })

  it('C:\\Users\\yay35\\..\\..\\Windows\\foo → normalize sonrası FORBIDDEN_PATH', () => {
    expectCode(() => assertAllowed('C:\\Users\\yay35\\..\\..\\Windows\\foo'), 'FORBIDDEN_PATH')
  })

  it('\\\\server\\share\\file → INVALID_PATH (UNC reddi)', () => {
    expectCode(() => assertAllowed('\\\\server\\share\\file'), 'INVALID_PATH')
  })

  it('C:\\Program Files (x86)\\bar → FORBIDDEN_PATH', () => {
    expectCode(() => assertAllowed('C:\\Program Files (x86)\\bar'), 'FORBIDDEN_PATH')
  })

  it('C:\\Program Files\\bar → FORBIDDEN_PATH', () => {
    expectCode(() => assertAllowed('C:\\Program Files\\bar'), 'FORBIDDEN_PATH')
  })

  it('ProgramData → FORBIDDEN_PATH', () => {
    expectCode(() => assertAllowed('C:\\ProgramData\\uygulama\\veri.db'), 'FORBIDDEN_PATH')
  })

  it('boş string / null / undefined / göreli yol → INVALID_PATH', () => {
    expectCode(() => assertAllowed(''), 'INVALID_PATH')
    expectCode(() => assertAllowed(null as unknown as string), 'INVALID_PATH')
    expectCode(() => assertAllowed(undefined as unknown as string), 'INVALID_PATH')
    expectCode(() => assertAllowed('goreli\\yol.txt'), 'INVALID_PATH')
  })

  it('sistem sürücüsü kökü C:\\ reddedilir, altındaki homedir reddedilmez', () => {
    expectCode(() => assertAllowed('C:\\'), 'FORBIDDEN_PATH')
    expect(isAllowed('C:\\Users\\yay35\\Belgeler\\dosya.txt')).toBe(true)
  })

  it('AppData Microsoft klasörleri reddedilir', () => {
    expectCode(
      () => assertAllowed('C:\\Users\\yay35\\AppData\\Roaming\\Microsoft\\Windows\\x'),
      'FORBIDDEN_PATH'
    )
    expectCode(
      () => assertAllowed('C:\\Users\\yay35\\AppData\\Local\\Microsoft\\Edge\\x'),
      'FORBIDDEN_PATH'
    )
  })

  it('homedir dışındaki normal yol (safe_roots yokken) FORBIDDEN_PATH', () => {
    expectCode(() => assertAllowed('C:\\Users\\baskasi\\dosya.txt'), 'FORBIDDEN_PATH')
    expectCode(() => assertAllowed('D:\\Projects\\a.txt'), 'FORBIDDEN_PATH')
  })

  it('homedir içindeki diğer AppData klasörleri izinli', () => {
    expect(isAllowed('C:\\Users\\yay35\\AppData\\Local\\Temp\\x.txt')).toBe(true)
  })

  it('assertAllowedMany ilk geçersiz yolda fırlatır', () => {
    expect(() =>
      assertAllowedMany(['C:\\Users\\yay35\\a.txt', 'C:\\Windows\\x', 'C:\\Users\\yay35\\b.txt'])
    ).toThrow(PathGuardError)
    expect(() =>
      assertAllowedMany(['C:\\Users\\yay35\\a.txt', 'C:\\Users\\yay35\\b.txt'])
    ).not.toThrow()
  })

  it('allowedRoots / allowedRootsProvider ek kökleri izin verir', () => {
    configurePathGuard({
      homeDir: HOME,
      systemDrive: 'C:',
      allowedRoots: ['D:\\SabitKok'],
      allowedRootsProvider: () => ['D:\\VeritabaniKok']
    })
    expect(isAllowed('D:\\SabitKok\\a.txt')).toBe(true)
    expect(isAllowed('D:\\VeritabaniKok\\alt\\b.txt')).toBe(true)
    expect(isAllowed('C:\\Users\\yay35\\test.txt')).toBe(true)
    expectCode(() => assertAllowed('D:\\Baska\\c.txt'), 'FORBIDDEN_PATH')
  })

  it('260 karakterden uzun homedir yolu uyarı loglanır ama engellenmez', () => {
    const longPath = `C:\\Users\\yay35\\${'a'.repeat(280)}\\dosya.txt`
    expect(isAllowed(longPath)).toBe(true)
  })
})

describe('pathGuard symlink/junction kaçışı', () => {
  it('homedir dışını gösteren junction/symlink reddedilir', (ctx) => {
    const dir = mkdtempSync(join(tmpdir(), 'ac-pg-symlink-'))
    const linkPath = join(dir, 'kacis')
    configurePathGuard({ homeDir: homedir(), allowedRoots: [dir] })
    try {
      try {
        symlinkSync('C:\\Windows', linkPath, process.platform === 'win32' ? 'junction' : 'dir')
      } catch {
        ctx.skip()
        return
      }

      // Lexical olarak izinli görünür; gerçek yolu yasak köke çıkıyor.
      expectCode(() => assertAllowed(join(linkPath, 'System32', 'foo')), 'SYMLINK_ESCAPE')
      expect(isAllowed(join(linkPath, 'System32', 'foo'))).toBe(false)
    } finally {
      resetPathGuard()
      // Junction'ı hedefe girmeden yalnızca bağlantı olarak kaldır.
      try {
        if (existsSync(linkPath)) rmdirSync(linkPath)
      } catch {
        // temizlik en iyi çaba
      }
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
