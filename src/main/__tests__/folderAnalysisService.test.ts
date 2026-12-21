import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { createOperationsRepo } from '../repositories/operationsRepo'
import { createFileService } from '../services/fileService'
import {
  createFolderAnalysisService,
  type FolderAnalysisService
} from '../services/folderAnalysisService'

describe('folderAnalysisService', () => {
  let root: string
  let dbHandle: DbHandle
  let service: FolderAnalysisService

  function writeIn(name: string, content: string | Buffer): void {
    const path = join(root, name)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, content)
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-deep-analysis-'))
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
    dbHandle = createDb(':memory:')
    const fileService = createFileService({ operationsRepo: createOperationsRepo(dbHandle.db) })
    service = createFolderAnalysisService({ scanFolder: fileService.scanFolder })

    writeIn('a.txt', 'hello')
    writeIn('large.dat', Buffer.alloc(1024, 1))
    writeIn('level1/level2/level3/nested.txt', Buffer.alloc(10240, 2))
    mkdirSync(join(root, 'empty'))
    mkdirSync(join(root, 'level1', 'empty-child'))
  })

  afterEach(() => {
    resetPathGuard()
    dbHandle.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('boyut, dosya/klasör sayısı ve uzantı dağılımını hesaplar', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: true })

    expect(result).toMatchObject({ totalSize: 11269, fileCount: 3, dirCount: 5 })
    expect(result.byExtension.txt).toEqual({ count: 2, size: 10245 })
    expect(result.byExtension.dat).toEqual({ count: 1, size: 1024 })
  })

  it('largestFiles listesini boyuta göre azalan sıralar ve topN uygular', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: true, topN: 2 })

    expect(result.largestFiles.map((file) => file.size)).toEqual([10240, 1024])
  })

  it('topN=0 ile en büyük dosya listesini boş döndürür', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: true, topN: 0 })

    expect(result.largestFiles).toEqual([])
  })

  it('dosyaları doğru sizeHistogram bucket’larına yerleştirir', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: true })

    expect(result.sizeHistogram).toEqual([
      { bucket: '<1KB', count: 1 },
      { bucket: '1-10KB', count: 1 },
      { bucket: '10-100KB', count: 1 },
      { bucket: '100KB-1MB', count: 0 },
      { bucket: '1-10MB', count: 0 },
      { bucket: '10-100MB', count: 0 },
      { bucket: '≥100MB', count: 0 }
    ])
  })

  it('recursive=false yalnızca kökün doğrudan çocuklarını analiz eder', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: false })

    expect(result).toMatchObject({ totalSize: 1029, fileCount: 2, dirCount: 2 })
    expect(result.emptyDirs).toEqual([])
  })

  it('recursive analizde doğrudan çocuğu olmayan boş klasörleri listeler', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: true })

    expect(result.emptyDirs).toEqual(
      [join(root, 'empty'), join(root, 'level1', 'empty-child')].sort()
    )
  })

  it('1000+ dosyada progress bildirir ve analizi tamamlar', async () => {
    const manyFilesDir = join(root, 'many-files')
    mkdirSync(manyFilesDir)
    for (let index = 0; index < 1000; index += 1) {
      writeFileSync(join(manyFilesDir, `file-${index}.txt`), 'x')
    }

    const updates: Array<{ processed: number; total: number }> = []
    const startedAt = Date.now()
    const result = await service.deepAnalyzeFolder(
      root,
      { recursive: true },
      (processed, total) => {
        updates.push({ processed, total })
      }
    )
    const durationMs = Date.now() - startedAt

    expect(result.fileCount).toBe(1003)
    expect(updates.length).toBeGreaterThan(2)
    const finalProgress = updates[updates.length - 1]
    expect(finalProgress.processed).toBe(finalProgress.total)
    console.info(`[performans] 1000+ dosyanın derin analizi: ${durationMs} ms`)
  })

  it('en derin klasör yolunu göreli derinliğiyle döndürür', async () => {
    const result = await service.deepAnalyzeFolder(root, { recursive: true })

    expect(result.deepestPath).toEqual({
      path: join(root, 'level1', 'level2', 'level3'),
      depth: 3
    })
  })
})
