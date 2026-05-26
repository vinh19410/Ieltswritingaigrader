import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { parseWritingQuestionImportFile, WritingQuestionImportFileError } from './parse-writing-question-import-file.js'

let tempDir = ''

describe('parseWritingQuestionImportFile', () => {
  before(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'writing-question-importer-'))
  })

  after(async () => {
    await rm(tempDir, { force: true, recursive: true })
  })

  it('accepts a top-level records object', async () => {
    const fixture = await readFile(
      new URL('./__fixtures__/youpass-writing-sample.json', import.meta.url),
      'utf8',
    )
    const filePath = join(tempDir, 'records-object.json')
    await writeFile(filePath, fixture)

    const parsed = await parseWritingQuestionImportFile(filePath)

    assert.equal(parsed.records.length, 2)
    assert.equal(parsed.issues.length, 0)
  })

  it('accepts a top-level array', async () => {
    const filePath = join(tempDir, 'records-array.json')
    await writeFile(filePath, JSON.stringify([{ task: 'Task 1' }]))

    const parsed = await parseWritingQuestionImportFile(filePath)

    assert.equal(parsed.records.length, 1)
  })

  it('rejects malformed JSON', async () => {
    const filePath = join(tempDir, 'malformed.json')
    await writeFile(filePath, '{')

    await assert.rejects(
      () => parseWritingQuestionImportFile(filePath),
      WritingQuestionImportFileError,
    )
  })
})
