import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ImportWritingQuestionsUsageError,
  parseImportWritingQuestionsArgs,
} from './parse-import-writing-questions-args.js'

describe('parseImportWritingQuestionsArgs', () => {
  it('requires an input path', () => {
    assert.throws(
      () => parseImportWritingQuestionsArgs([]),
      ImportWritingQuestionsUsageError,
    )
  })

  it('defaults to dry-run mode', () => {
    const args = parseImportWritingQuestionsArgs(['--input', 'sample.json'])

    assert.equal(args.apply, false)
    assert.equal(args.inputPath, 'sample.json')
    assert.equal(args.sourceName, 'local-export')
  })

  it('parses apply mode and optional metadata', () => {
    const args = parseImportWritingQuestionsArgs([
      '--input',
      'sample.json',
      '--apply',
      '--source-name',
      'youpass-manual',
      '--collection',
      'writing_questions_import_test',
    ])

    assert.equal(args.apply, true)
    assert.equal(args.collectionName, 'writing_questions_import_test')
    assert.equal(args.sourceName, 'youpass-manual')
  })

  it('accepts pnpm argument separator when forwarded to the script', () => {
    const args = parseImportWritingQuestionsArgs([
      '--',
      '--input',
      'sample.json',
      '--apply',
    ])

    assert.equal(args.apply, true)
    assert.equal(args.inputPath, 'sample.json')
  })
})
