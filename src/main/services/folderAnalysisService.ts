import { extname, relative, resolve, sep } from 'path'
import type {
  DeepAnalysis,
  DeepAnalyzeOptionsInput as DeepAnalysisOptions,
  FileEntry,
  ScanOptions
} from '../../shared/schemas/fileOperations'
import * as pathGuard from '../infra/pathGuard'
import type { AnalysisProgress } from './duplicateService'

export interface FolderAnalysisServiceDeps {
  scanFolder: (dir: string, options?: ScanOptions) => Promise<FileEntry[]>
  assertAllowed?: (targetPath: string) => void
}

export interface FolderAnalysisService {
  deepAnalyzeFolder: (
    rootDir: string,
    options: DeepAnalysisOptions,
    onProgress?: AnalysisProgress
  ) => Promise<DeepAnalysis>
}

const HISTOGRAM_BUCKETS = [
  { bucket: '<1KB', max: 1024 },
  { bucket: '1-10KB', max: 10 * 1024 },
  { bucket: '10-100KB', max: 100 * 1024 },
  { bucket: '100KB-1MB', max: 1024 * 1024 },
  { bucket: '1-10MB', max: 10 * 1024 * 1024 },
  { bucket: '10-100MB', max: 100 * 1024 * 1024 },
  { bucket: '≥100MB', max: Number.POSITIVE_INFINITY }
] as const

function reportProgress(
  callback: AnalysisProgress | undefined,
  processed: number,
  total: number
): void {
  if (!callback) return
  if (processed === 0 || processed === total || processed % 25 === 0) {
    callback(processed, total)
  }
}

function extensionOf(file: FileEntry): string {
  return extname(file.name).replace(/^\./, '').toLowerCase()
}

function relativeDepth(rootDir: string, targetPath: string): number {
  const path = relative(rootDir, targetPath)
  return path ? path.split(sep).filter(Boolean).length : 0
}

export function createFolderAnalysisService(
  deps: FolderAnalysisServiceDeps
): FolderAnalysisService {
  const assertAllowed = deps.assertAllowed ?? pathGuard.assertAllowed

  async function deepAnalyzeFolder(
    rootDir: string,
    options: DeepAnalysisOptions,
    onProgress?: AnalysisProgress
  ): Promise<DeepAnalysis> {
    assertAllowed(rootDir)
    const root = resolve(rootDir)
    const topN = options.topN ?? 10
    if (!Number.isSafeInteger(topN) || topN < 0 || topN > 1000) {
      throw new Error('topN 0 ile 1000 arasında bir tam sayı olmalı')
    }

    const entries = await deps.scanFolder(root, { recursive: options.recursive })
    const extensionSummaries = new Map<string, { count: number; size: number }>()
    const directories = new Set<string>()
    const hasChildren = new Set<string>()
    const files: FileEntry[] = []
    let totalSize = 0
    let fileCount = 0
    let dirCount = 0
    let deepestPath = { path: root, depth: 0 }
    const histogramCounts = HISTOGRAM_BUCKETS.map(() => 0)

    reportProgress(onProgress, 0, entries.length)
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index]
      assertAllowed(entry.path)
      const parentPath = resolve(entry.path, '..')
      hasChildren.add(parentPath)

      if (entry.isDirectory) {
        dirCount += 1
        directories.add(entry.path)
        const depth = relativeDepth(root, entry.path)
        if (
          depth > deepestPath.depth ||
          (depth === deepestPath.depth && entry.path < deepestPath.path)
        ) {
          deepestPath = { path: entry.path, depth }
        }
      } else {
        fileCount += 1
        totalSize += entry.size
        files.push(entry)
        const ext = extensionOf(entry)
        const summary = extensionSummaries.get(ext) ?? { count: 0, size: 0 }
        summary.count += 1
        summary.size += entry.size
        extensionSummaries.set(ext, summary)

        const bucketIndex = HISTOGRAM_BUCKETS.findIndex((bucket) => entry.size < bucket.max)
        histogramCounts[bucketIndex === -1 ? histogramCounts.length - 1 : bucketIndex] += 1
      }
      reportProgress(onProgress, index + 1, entries.length)
      if ((index + 1) % 25 === 0) {
        await new Promise<void>((resolveYield) => setImmediate(resolveYield))
      }
    }

    const largestFiles = files
      .sort((a, b) => b.size - a.size || a.path.localeCompare(b.path))
      .slice(0, topN)
    const emptyDirs = options.recursive
      ? Array.from(directories)
          .filter((dir) => !hasChildren.has(dir))
          .sort((a, b) => a.localeCompare(b))
      : []

    return {
      totalSize,
      fileCount,
      dirCount,
      byExtension: Object.fromEntries(extensionSummaries),
      largestFiles,
      deepestPath,
      emptyDirs,
      sizeHistogram: HISTOGRAM_BUCKETS.map((bucket, index) => ({
        bucket: bucket.bucket,
        count: histogramCounts[index]
      }))
    }
  }

  return { deepAnalyzeFolder }
}
