import { homedir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { PathGuardError } from '../infra/errors'
import { createSafeRootsRepo, type SafeRootsRepo } from '../repositories/safeRootsRepo'

describe('safeRootsRepo', () => {
  let handle: DbHandle
  let repo: SafeRootsRepo

  beforeEach(() => {
    handle = createDb(':memory:')
    repo = createSafeRootsRepo(handle.db)
  })

  afterEach(() => {
    handle.close()
  })

  it('add / list / remove round-trip', () => {
    const projects = join(homedir(), 'Projects')
    expect(repo.list()).toEqual([])

    repo.add(projects)

    const rows = repo.list()
    expect(rows).toHaveLength(1)
    expect(rows[0].path.toLowerCase()).toBe(projects.toLowerCase())
    expect(typeof rows[0].id).toBe('number')
    expect(typeof rows[0].createdAt).toBe('number')

    repo.remove(rows[0].id)
    expect(repo.list()).toEqual([])
  })

  it('homedir altı olmayan ve mevcut safe_roots dışındaki yolu reddeder', () => {
    expect(() => repo.add('D:\\Projects')).toThrow(PathGuardError)
    expect(() => repo.add('C:\\Windows\\System32')).toThrow(PathGuardError)
    expect(() => repo.add('C:\\Users\\baska-kullanici\\dosya.txt')).toThrow(PathGuardError)
    expect(repo.list()).toEqual([])
  })

  it('mevcut güvenli kökün altındaki yolu kabul eder', () => {
    const base = join(homedir(), 'Projects')
    repo.add(base)

    const nested = join(base, 'alt', 'proje')
    expect(() => repo.add(nested)).not.toThrow()
    expect(repo.list()).toHaveLength(2)
  })

  it('aynı kök tekrar eklenirse reddedilir', () => {
    const projects = join(homedir(), 'Projects')
    repo.add(projects)
    expect(() => repo.add(projects)).toThrow(/zaten kayıtlı/)
    expect(() => repo.add(`${projects.toUpperCase()}\\`)).toThrow(/zaten kayıtlı/)
  })

  it('resolveAll homedir ve kayıtlı kökleri tekilleştirerek döndürür', () => {
    const projects = join(homedir(), 'Projects')
    repo.add(projects)
    repo.add(homedir())

    const all = repo.resolveAll().map((p) => p.toLowerCase())
    expect(all).toHaveLength(2)
    expect(all).toContain(homedir().toLowerCase())
    expect(all).toContain(projects.toLowerCase())
  })

  it('remove olmayan kimlikte hata vermez', () => {
    expect(() => repo.remove(9999)).not.toThrow()
  })
})
