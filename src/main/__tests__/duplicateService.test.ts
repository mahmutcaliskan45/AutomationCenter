import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { PathGuardError } from '../infra/errors'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createDuplicateService, type DuplicateService } from '../services/duplicateService'
import { createFileService } from '../services/fileService'

describe('duplicateService', () => {
  let root: string
  let dbHandle: DbHandle
  let service: DuplicateService

  function writeIn(dir: string, name: string, content: string | Buffer): string {
    const path = join(dir, name)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, content)
    return path
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-duplicates-'))
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
    dbHandle = createDb(':memory:')
    const fileService = createFileService({ operationsRepo: createOperationsRepo(dbHandle.db) })
    service = createDuplicateService({ scanFolder: fileService.scanFolder })
  })

  afterEach(() => {
    resetPathGuard()
    dbHandle.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('aynı içerikli üç dosyayı tek grupta döndürür', async () => {
    writeIn(root, 'a.txt', 'aynı içerik')
    writeIn(root, 'b.txt', 'aynı içerik')
    writeIn(root, 'c.txt', 'aynı içerik')

    const groups = await service.findDuplicates(root, { recursive: true })

    expect(groups).toHaveLength(1)
    expect(groups[0].files).toHaveLength(3)
    expect(groups[0].hash).toMatch(/^[a-f0-9]{64}$/)
    expect(groups[0].size).toBe(Buffer.byteLength('aynı içerik'))
  })

  it('farklı içerikli aynı boyutlu dosyaları eşleştirmez', async () => {
    writeIn(root, 'a.txt', 'hello')
    writeIn(root, 'b.txt', 'world')

    await expect(service.findDuplicates(root, { recursive: true })).resolves.toEqual([])
  })

  it('aynı içeriğin farklı boyutlu dosyalarını eşleştirmez', async () => {
    writeIn(root, 'a.txt', 'same')
    writeIn(root, 'b.txt', 'same ')

    await expect(service.findDuplicates(root, { recursive: true })).resolves.toEqual([])
  })

  it('recursive seçeneğine göre alt klasör dosyalarını dahil eder', async () => {
    writeIn(root, 'nested/a.txt', 'nested duplicate')
    writeIn(root, 'nested/b.txt', 'nested duplicate')

    await expect(service.findDuplicates(root, { recursive: false })).resolves.toEqual([])
    const groups = await service.findDuplicates(root, { recursive: true })
    expect(groups).toHaveLength(1)
    expect(groups[0].files).toHaveLength(2)
  })

  it('minSizeBytes altındaki dosyaları atlar', async () => {
    writeIn(root, 'small-a.txt', 'tiny')
    writeIn(root, 'small-b.txt', 'tiny')
    writeIn(root, 'large-a.txt', 'large file')
    writeIn(root, 'large-b.txt', 'large file')

    const groups = await service.findDuplicates(root, {
      recursive: true,
      minSizeBytes: 5
    })

    expect(groups).toHaveLength(1)
    expect(groups[0].files.map((file) => file.name).sort()).toEqual(['large-a.txt', 'large-b.txt'])
  })

  it('aynı ilk 4KB ancak farklı son içeriğe sahip dosyaları ayırır', async () => {
    const sharedPrefix = 'x'.repeat(4096)
    writeIn(root, 'a.bin', Buffer.from(`${sharedPrefix}a`))
    writeIn(root, 'b.bin', Buffer.from(`${sharedPrefix}b`))

    await expect(service.findDuplicates(root, { recursive: true })).resolves.toEqual([])
  })

  it('minSizeBytes=0 ile aynı boş içerikli dosyaları eşleştirir', async () => {
    writeIn(root, 'empty-a.bin', Buffer.alloc(0))
    writeIn(root, 'empty-b.bin', Buffer.alloc(0))

    const groups = await service.findDuplicates(root, { recursive: true, minSizeBytes: 0 })

    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ size: 0, files: [{ size: 0 }, { size: 0 }] })
  })

  it('önceden iptal edilmiş AbortSignal ile taramayı başlatmaz', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      service.findDuplicates(root, { recursive: true }, controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('homedir dışındaki ve izin verilmeyen kökü pathGuard ile reddeder', async () => {
    const outsideRoot = mkdtempSync(join(tmpdir(), 'ac-outside-'))
    configurePathGuard({ homeDir: join(root, 'synthetic-home'), allowedRoots: [root] })
    try {
      await expect(service.findDuplicates(outsideRoot, { recursive: true })).rejects.toBeInstanceOf(
        PathGuardError
      )
    } finally {
      rmSync(outsideRoot, { recursive: true, force: true })
    }
  })
})
