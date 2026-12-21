import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configurePathGuard, resetPathGuard } from '../infra/pathGuard'
import { applyUndo, buildUndoPayload, createUndoToken } from '../infra/undoManager'

describe('undoManager', () => {
  let root: string
  let workDir: string
  let trashDir: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ac-undo-'))
    workDir = join(root, 'work')
    trashDir = join(root, 'trash')
    mkdirSync(workDir, { recursive: true })
    mkdirSync(trashDir, { recursive: true })
    configurePathGuard({ homeDir: homedir(), allowedRoots: [root] })
  })

  afterEach(() => {
    resetPathGuard()
    rmSync(root, { recursive: true, force: true })
  })

  it('createUndoToken uuid v4 üretir ve her çağrıda farklıdır', () => {
    const first = createUndoToken()
    const second = createUndoToken()
    expect(first).not.toBe(second)
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  })

  it('buildUndoPayload türlere göre doğru veri üretir', () => {
    expect(buildUndoPayload('move', { sourcePath: 'a', targetPath: 'b' })).toEqual({
      from: 'a',
      to: 'b'
    })
    expect(buildUndoPayload('rename', { sourcePath: 'a', targetPath: 'b' })).toEqual({
      oldPath: 'a',
      newPath: 'b'
    })
    expect(buildUndoPayload('copy', { sourcePath: 'a', targetPath: 'b' })).toEqual({
      sourcePath: 'a',
      targetPath: 'b'
    })
    expect(buildUndoPayload('delete', { sourcePath: 'a', targetPath: 'b' })).toEqual({
      trashPath: 'b',
      originalPath: 'a'
    })
  })

  it('move geri alma: dosya orijinal yerine döner', async () => {
    const src = join(workDir, 'kaynak.txt')
    const dst = join(workDir, 'hedef.txt')
    writeFileSync(src, 'tasindi')
    renameSync(src, dst)

    await applyUndo('move', buildUndoPayload('move', { sourcePath: src, targetPath: dst }))

    expect(existsSync(src)).toBe(true)
    expect(readFileSync(src, 'utf8')).toBe('tasindi')
    expect(existsSync(dst)).toBe(false)
  })

  it('rename geri alma: dosya eski adına döner', async () => {
    const oldPath = join(workDir, 'eski.txt')
    const newPath = join(workDir, 'yeni.txt')
    writeFileSync(oldPath, 'ad')
    renameSync(oldPath, newPath)

    await applyUndo(
      'rename',
      buildUndoPayload('rename', { sourcePath: oldPath, targetPath: newPath })
    )

    expect(existsSync(oldPath)).toBe(true)
    expect(readFileSync(oldPath, 'utf8')).toBe('ad')
    expect(existsSync(newPath)).toBe(false)
  })

  it('copy geri alma: kopya hedefi silinir, kaynak kalır', async () => {
    const src = join(workDir, 'kaynak.txt')
    const dst = join(workDir, 'kopya.txt')
    writeFileSync(src, 'orijinal')
    copyFileSync(src, dst)

    await applyUndo('copy', buildUndoPayload('copy', { sourcePath: src, targetPath: dst }))

    expect(existsSync(dst)).toBe(false)
    expect(existsSync(src)).toBe(true)
    expect(readFileSync(src, 'utf8')).toBe('orijinal')
  })

  it('PDF çıktısı geri alma yalnızca üretilen hedefi kaldırır', async () => {
    const output = join(workDir, 'output.pdf')
    writeFileSync(output, 'generated')
    await applyUndo('pdf_output', { createdPath: output })
    expect(existsSync(output)).toBe(false)
  })

  it('delete geri alma: çöpteki dosya orijinal yerine döner', async () => {
    const original = join(workDir, 'silinen.txt')
    const trashPath = join(trashDir, 'op-1__silinen.txt')
    writeFileSync(original, 'cop')
    renameSync(original, trashPath)

    await applyUndo(
      'delete',
      buildUndoPayload('delete', { sourcePath: original, targetPath: trashPath })
    )

    expect(existsSync(original)).toBe(true)
    expect(readFileSync(original, 'utf8')).toBe('cop')
    expect(existsSync(trashPath)).toBe(false)
  })

  it('move geri alma hedefi doluysa çakışma hatası verir ve yarım işlem bırakmaz', async () => {
    const src = join(workDir, 'kaynak.txt')
    const dst = join(workDir, 'hedef.txt')
    writeFileSync(dst, 'yeni hedef')
    writeFileSync(src, 'mevcut kaynak')

    await expect(
      applyUndo('move', buildUndoPayload('move', { sourcePath: src, targetPath: dst }))
    ).rejects.toThrow(/zaten mevcut/)

    expect(readFileSync(src, 'utf8')).toBe('mevcut kaynak')
    expect(readFileSync(dst, 'utf8')).toBe('yeni hedef')
  })
})
