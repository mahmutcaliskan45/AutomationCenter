import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type DbHandle } from '../db/client'
import { automationRuns } from '../db/schema'
import { createRunRepo, type RunRepo } from '../repositories/runRepo'

describe('runRepo', () => {
  let handle: DbHandle
  let repo: RunRepo
  beforeEach(() => {
    handle = createDb(':memory:')
    repo = createRunRepo(handle.db)
  })
  afterEach(() => handle.close())

  it('run and step kayıtlarını oluşturur, günceller ve round-trip okur', () => {
    repo.createRun({
      id: 'run-1',
      automationId: 'auto-1',
      automationName: 'Demo',
      variables: { folder: 'x' },
      startedAt: 10
    })
    const stepId = repo.addStep({
      runId: 'run-1',
      stepIndex: 0,
      stepType: 'scanFolder',
      status: 'running',
      startedAt: 11
    })
    repo.updateStep(stepId, 'success', {
      finishedAt: 12,
      message: '2 dosya',
      details: { count: 2 }
    })
    repo.finishRun('run-1', 'success', 13, undefined, {
      total: 1,
      succeeded: 1,
      failed: 0,
      skipped: 0
    })
    expect(repo.getRun('run-1')).toMatchObject({
      status: 'success',
      startedAt: 10,
      finishedAt: 13,
      variablesJson: '{"folder":"x"}'
    })
    expect(repo.getRunSteps('run-1')).toMatchObject([
      {
        id: stepId,
        status: 'success',
        startedAt: 11,
        finishedAt: 12,
        message: '2 dosya',
        detailsJson: '{"count":2}'
      }
    ])
    expect(repo.listRuns()).toHaveLength(1)
  })

  it('eksik kimliklerde undefined döndürür ve değişken verilmezse null saklar', () => {
    repo.createRun({ id: 'plain', automationName: 'Plain' })
    expect(repo.getRun('missing')).toBeUndefined()
    expect(repo.getRun('plain')?.variablesJson).toBeNull()
    expect(repo.getRunSteps('plain')).toEqual([])
  })

  it('filtreli liste durumu, otomasyon, tarih aralığı ve offset toplamını uygular', () => {
    repo.createRun({
      id: 'old',
      automationId: 'auto-a',
      automationName: 'A',
      status: 'success',
      startedAt: 10
    })
    repo.createRun({
      id: 'middle',
      automationId: 'auto-b',
      automationName: 'B',
      status: 'failed',
      startedAt: 20
    })
    repo.createRun({
      id: 'new',
      automationId: 'auto-a',
      automationName: 'A',
      status: 'success',
      startedAt: 30
    })

    expect(
      repo.listRunsFiltered({
        status: 'success',
        automationId: 'auto-a',
        fromTimestamp: 15,
        toTimestamp: 35
      })
    ).toMatchObject({
      runs: [{ id: 'new' }],
      total: 1
    })
    expect(repo.listRunsFiltered({ limit: 1, offset: 1 }).total).toBe(3)
  })

  it('getRunWithSteps tek çağrıda çalıştırma ve adımları döndürür', () => {
    repo.createRun({ id: 'detail', automationName: 'Detail' })
    repo.addStep({ runId: 'detail', stepIndex: 0, stepType: 'wait', status: 'success' })

    expect(repo.getRunWithSteps('detail')).toMatchObject({
      run: { id: 'detail' },
      steps: [{ runId: 'detail' }]
    })
    expect(repo.getRunWithSteps('missing')).toBeUndefined()
  })

  it('bitiş hatasını ve özet JSON alanını kaydeder', () => {
    repo.createRun({ id: 'failed', automationName: 'Failed' })
    const summary = { total: 1, succeeded: 0, failed: 1, skipped: 0 }
    repo.finishRun('failed', 'failed', 55, 'disk error', summary)
    expect(repo.getRun('failed')).toMatchObject({
      status: 'failed',
      finishedAt: 55,
      error: 'disk error',
      summaryJson: JSON.stringify(summary)
    })
  })

  it('limit değerini güvenli aralığa alır ve run silinince adımları cascade siler', () => {
    repo.createRun({ id: 'run-2', automationName: 'second' })
    repo.addStep({ runId: 'run-2', stepIndex: 0, stepType: 'createFolder', status: 'success' })
    expect(repo.listRuns(0)).toHaveLength(1)
    handle.db.delete(automationRuns).run()
    expect(repo.getRunSteps('run-2')).toEqual([])
  })
})
