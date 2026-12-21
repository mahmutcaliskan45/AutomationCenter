import { createHash } from 'crypto'
import { createReadStream } from 'fs'
import type {
  DuplicateGroup,
  DuplicateOptionsInput as DuplicateOptions,
  FileEntry,
  ScanOptions
} from '../../shared/schemas/fileOperations'
import * as pathGuard from '../infra/pathGuard'

export type AnalysisProgress = (processed: number, total: number) => void

export interface DuplicateServiceDeps {
  scanFolder: (dir: string, options?: ScanOptions) => Promise<FileEntry[]>
  assertAllowed?: (targetPath: string) => void
}

export interface DuplicateService {
  findDuplicates: (
    rootDir: string,
    options: DuplicateOptions,
    signal?: AbortSignal,
    onProgress?: AnalysisProgress
  ) => Promise<DuplicateGroup[]>
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return
  const error = new Error('İşlem iptal edildi')
  error.name = 'AbortError'
  throw error
}

async function hashFile(
  filePath: string,
  algorithm: 'sha256',
  signal: AbortSignal | undefined,
  partial: boolean
): Promise<string> {
  throwIfAborted(signal)
  const hash = createHash(algorithm)
  if (partial) {
    const stream = createReadStream(filePath, { start: 0, end: 4095 })
    const abort = (): void => {
      const error = new Error('İşlem iptal edildi')
      error.name = 'AbortError'
      stream.destroy(error)
    }
    signal?.addEventListener('abort', abort, { once: true })
    try {
      for await (const chunk of stream) {
        throwIfAborted(signal)
        hash.update(chunk as Buffer)
      }
    } finally {
      signal?.removeEventListener('abort', abort)
    }
    return hash.digest('hex')
  }

  const stream = createReadStream(filePath)
  const abort = (): void => {
    const error = new Error('İşlem iptal edildi')
    error.name = 'AbortError'
    stream.destroy(error)
  }
  signal?.addEventListener('abort', abort, { once: true })
  try {
    for await (const chunk of stream) {
      throwIfAborted(signal)
      hash.update(chunk as Buffer)
    }
  } finally {
    signal?.removeEventListener('abort', abort)
  }
  return hash.digest('hex')
}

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

export function createDuplicateService(deps: DuplicateServiceDeps): DuplicateService {
  const assertAllowed = deps.assertAllowed ?? pathGuard.assertAllowed

  async function findDuplicates(
    rootDir: string,
    options: DuplicateOptions,
    signal?: AbortSignal,
    onProgress?: AnalysisProgress
  ): Promise<DuplicateGroup[]> {
    assertAllowed(rootDir)
    throwIfAborted(signal)
    const algorithm = options.hashAlgorithm ?? 'sha256'
    const minSizeBytes = options.minSizeBytes ?? 1
    if (!Number.isSafeInteger(minSizeBytes) || minSizeBytes < 0) {
      throw new Error('minSizeBytes sıfır veya pozitif bir tam sayı olmalı')
    }

    const entries = await deps.scanFolder(rootDir, { recursive: options.recursive })
    throwIfAborted(signal)
    const files = entries.filter((entry) => !entry.isDirectory && entry.size >= minSizeBytes)
    const bySize = new Map<number, FileEntry[]>()
    for (const file of files) {
      assertAllowed(file.path)
      const group = bySize.get(file.size) ?? []
      group.push(file)
      bySize.set(file.size, group)
    }

    const candidates = Array.from(bySize.values())
      .filter((group) => group.length > 1)
      .flat()
    reportProgress(onProgress, 0, candidates.length)
    const partialGroups = new Map<string, FileEntry[]>()
    for (let index = 0; index < candidates.length; index += 1) {
      throwIfAborted(signal)
      const file = candidates[index]
      assertAllowed(file.path)
      const partialHash =
        file.size === 0
          ? createHash(algorithm).digest('hex')
          : await hashFile(file.path, algorithm, signal, true)
      const key = `${file.size}:${partialHash}`
      const group = partialGroups.get(key) ?? []
      group.push(file)
      partialGroups.set(key, group)
      reportProgress(onProgress, index + 1, candidates.length)
    }

    const fullHashCandidates = Array.from(partialGroups.values())
      .filter((group) => group.length > 1)
      .flat()
    let completed = candidates.length
    const total = completed + fullHashCandidates.length
    reportProgress(onProgress, completed, total)

    const fullGroups = new Map<string, DuplicateGroup>()
    for (let index = 0; index < fullHashCandidates.length; index += 1) {
      throwIfAborted(signal)
      const file = fullHashCandidates[index]
      assertAllowed(file.path)
      const hash = await hashFile(file.path, algorithm, signal, false)
      const key = `${file.size}:${hash}`
      const group = fullGroups.get(key)
      if (group) group.files.push(file)
      else fullGroups.set(key, { hash, size: file.size, files: [file] })
      completed += 1
      reportProgress(onProgress, completed, total)
    }

    return Array.from(fullGroups.values())
      .filter((group) => group.files.length > 1)
      .sort((a, b) => a.size - b.size || a.hash.localeCompare(b.hash))
  }

  return { findDuplicates }
}
