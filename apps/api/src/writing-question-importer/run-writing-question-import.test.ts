import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import {
  runWritingQuestionImportRecords,
  runWritingQuestionImport,
  WritingQuestionImportGuardError,
} from './run-writing-question-import'
import type { WritingQuestionImportConfig } from './writing-question-import-schema'
import type { WritingQuestionRepositoryPort } from './writing-question-repository'

let tempDir = ''

const config: WritingQuestionImportConfig = {
  appName: 'test',
  collectionName: 'writing_questions_test',
  dbName: 'test_db',
  mongoUri: 'mongodb://localhost:27017/test_db',
  serverSelectionTimeoutMs: 100,
}

describe('runWritingQuestionImport', () => {
  before(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'writing-question-importer-run-'))
  })

  after(async () => {
    await rm(tempDir, { force: true, recursive: true })
  })

  it('keeps dry-run read-only', async () => {
    const calls: string[] = []
    const repository = createStubRepository(calls, new Set())
    const inputPath = await writeFixture('dry-run.json')

    const result = await runWritingQuestionImport({
      apply: false,
      config,
      inputPath,
      repository,
      sourceName: 'manual-export',
    })

    assert.deepEqual(calls, ['findExistingContentHashes'])
    assert.equal(result.summary.mode, 'dry-run')
    assert.equal(result.summary.read, 3)
    assert.equal(result.summary.valid, 3)
    assert.equal(result.summary.duplicateInFile, 1)
    assert.equal(result.summary.wouldInsert, 2)
  })

  it('ensures indexes and upserts only in apply mode', async () => {
    const calls: string[] = []
    const repository = createStubRepository(calls, new Set())
    const inputPath = await writeFixture('apply.json')

    const result = await runWritingQuestionImport({
      apply: true,
      config,
      inputPath,
      repository,
      sourceName: 'manual-export',
    })

    assert.deepEqual(calls, ['ensureIndexes', 'upsertWritingQuestions'])
    assert.equal(result.summary.mode, 'apply')
    assert.equal(result.summary.inserted, 2)
    assert.equal(result.summary.updated, 0)
  })
})

describe('runWritingQuestionImportRecords maxInvalidRate guard', () => {
  it('aborts before ensureIndexes/upsert when the invalid rate exceeds the threshold', async () => {
    const calls: string[] = []
    const repository = createStubRepository(calls, new Set())

    await assert.rejects(
      () =>
        runWritingQuestionImportRecords({
          apply: true,
          maxInvalidRate: 0.2,
          rawRecords: [
            { prompt: 'Valid prompt one.', task: 'Task 1', title: 'Title 1', type: 'bar chart' },
            {}, // missing every required field -> invalid
            {}, // missing every required field -> invalid
          ],
          repository,
          sourceName: 'guard-test',
        }),
      (error: unknown) => error instanceof WritingQuestionImportGuardError,
    )

    assert.deepEqual(calls, [])
  })

  it('proceeds to upsert when the invalid rate stays within the threshold', async () => {
    const calls: string[] = []
    const repository = createStubRepository(calls, new Set())

    const result = await runWritingQuestionImportRecords({
      apply: true,
      maxInvalidRate: 0.2,
      rawRecords: [
        { prompt: 'Valid prompt one.', task: 'Task 1', title: 'Title 1', type: 'bar chart' },
        { prompt: 'Valid prompt two.', task: 'Task 2', title: 'Title 2', type: 'discussion' },
      ],
      repository,
      sourceName: 'guard-test',
    })

    assert.deepEqual(calls, ['ensureIndexes', 'upsertWritingQuestions'])
    assert.equal(result.summary.invalid, 0)
  })
})

function createStubRepository(
  calls: string[],
  existingHashes: Set<string>,
): WritingQuestionRepositoryPort {
  return {
    ensureIndexes: async () => {
      calls.push('ensureIndexes')
    },
    findExistingContentHashes: async () => {
      calls.push('findExistingContentHashes')
      return existingHashes
    },
    upsertWritingQuestions: async (records) => {
      calls.push('upsertWritingQuestions')
      return {
        inserted: records.length,
        updated: 0,
      }
    },
  }
}

async function writeFixture(fileName: string): Promise<string> {
  const inputPath = join(tempDir, fileName)
  await writeFile(
    inputPath,
    JSON.stringify({
      records: [
        {
          prompt: 'The chart shows weekly library visits.',
          task: 'Task 1',
          title: 'Library visits',
          type: 'line graph',
        },
        {
          prompt: 'The chart shows weekly library visits.',
          task: 'Task 1',
          title: 'Library visits',
          type: 'line graph',
        },
        {
          prompt: 'Some people prefer remote work. Discuss both views.',
          task: 'Task 2',
          title: 'Remote work',
          type: 'discussion',
        },
      ],
    }),
  )

  return inputPath
}
