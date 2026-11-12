import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  GradingEvalUsageError,
  parseGradingEvalArgs,
} from './parse-grading-eval-args'

describe('parseGradingEvalArgs', () => {
  it('requires an input file', () => {
    assert.throws(
      () => parseGradingEvalArgs([]),
      GradingEvalUsageError,
    )
  })

  it('parses dry-run matrix options', () => {
    const args = parseGradingEvalArgs(
      [
        '--input',
        'cases.json',
        '--models',
        'gpt-4o-mini,gpt-5.4-mini',
        '--dry-run',
        '--baseline-runs',
        'baseline.jsonl',
        '--judge-model',
        'judge-model',
        '--limit',
        '3',
        '--repeat',
        '2',
        '--provider-base-url',
        'https://api.openai.com/v1/',
      ],
      {},
      new Date('2026-06-30T00:00:00.000Z'),
    )

    assert.equal(args.dryRun, true)
    assert.equal(args.baselineRunsPath, 'baseline.jsonl')
    assert.equal(args.judgeModel, 'judge-model')
    assert.equal(args.inputPath, 'cases.json')
    assert.deepEqual(args.modelNames, ['gpt-4o-mini', 'gpt-5.4-mini'])
    assert.equal(args.limit, 3)
    assert.equal(args.repeat, 2)
    assert.equal(args.providerBaseUrl, 'https://api.openai.com/v1')
    assert.match(args.outputPath, /grading-eval-20260630T000000\.jsonl$/u)
  })

  it('uses env defaults for models and concurrency', () => {
    const args = parseGradingEvalArgs(
      ['--', '--input', 'cases.json'],
      {
        OPENAI_EVAL_MODELS: 'model-a,model-b',
        OPENAI_EVAL_CONCURRENCY: '4',
        OPENAI_EVAL_MAX_ATTEMPTS: '3',
      },
    )

    assert.deepEqual(args.modelNames, ['model-a', 'model-b'])
    assert.equal(args.concurrency, 4)
    assert.equal(args.maxAttempts, 3)
  })

  it('defaults modelNames to gpt-6-luna when CLI and env model overrides are omitted', () => {
    const args = parseGradingEvalArgs(['--input', 'cases.json'], {})

    assert.deepEqual(args.modelNames, ['gpt-6-luna'])
  })

  it('falls back to gpt-6-luna when OPENAI_MODEL or OPENAI_EVAL_MODELS contains only whitespace', () => {
    assert.deepEqual(
      parseGradingEvalArgs(['--input', 'cases.json'], { OPENAI_MODEL: '   ' }).modelNames,
      ['gpt-6-luna'],
    )
    assert.deepEqual(
      parseGradingEvalArgs(['--input', 'cases.json'], {
        OPENAI_EVAL_MODELS: '   ',
        OPENAI_MODEL: '  gpt-5.6-luna  ',
      }).modelNames,
      ['gpt-5.6-luna'],
    )
  })

  it('rejects unknown flags', () => {
    assert.throws(
      () => parseGradingEvalArgs(['--input', 'cases.json', '--modles', 'typo']),
      /Unknown option/u,
    )
  })

  it('parses explicit unsafe output override', () => {
    const args = parseGradingEvalArgs([
      '--input',
      'cases.json',
      '--output',
      '/tmp/raw-output.jsonl',
      '--allow-unsafe-output',
    ])

    assert.equal(args.allowUnsafeOutput, true)
  })
})
