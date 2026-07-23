import assert from 'node:assert/strict'
import { access, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import { GRADING_OPENAI_MAX_RETRIES, GRADING_OPENAI_TIMEOUT_MS } from '../grading/grading-openai-runtime'
import { GRADING_EVAL_OPENAI_MAX_RETRIES, GRADING_EVAL_OPENAI_TIMEOUT_MS, runGradingEval } from './run-grading-eval'

describe('runGradingEval', () => {
  it('dry-runs without an OpenAI key and does not create an output file', async () => {
    const outputPath = join(tmpdir(), `grading-eval-dry-run-${Date.now()}.jsonl`)
    await rm(outputPath, { force: true })

    const result = await runGradingEval(
      [
        '--input',
        resolve('src/grading-evals/fixtures/sample-cases.json'),
        '--models',
        'gpt-4o-mini,gpt-5.4-mini',
        '--output',
        outputPath,
        '--dry-run',
      ],
      {},
    )

    assert.equal(result.dryRun, true)
    // 4 fixture cases x 2 models (gpt-4o-mini, gpt-5.4-mini)
    assert.equal(result.rowCount, 8)
    await assert.rejects(() => access(outputPath))
  })

  it('rejects unsafe raw output paths for real runs unless explicitly allowed', async () => {
    await assert.rejects(
      () => runGradingEval(
        [
          '--input',
          resolve('src/grading-evals/fixtures/sample-cases.json'),
          '--output',
          join(tmpdir(), `unsafe-grading-eval-${Date.now()}.jsonl`),
        ],
        { OPENAI_API_KEY: 'test-key' },
      ),
      /Raw eval output must stay under src\/grading-evals\/output/u,
    )
  })

  it('requires a baseline artifact for live framework grading cases', async () => {
    await assert.rejects(
      () => runGradingEval(
        [
          '--input',
          resolve('src/grading-evals/fixtures/writing-framework-cases.json'),
          '--output',
          resolve('src/grading-evals/output/framework-without-baseline.jsonl'),
        ],
        { OPENAI_API_KEY: 'test-key' },
      ),
      /--baseline-runs/u,
    )
  })

  it('requires an independent judge model for live framework cases', async () => {
    const baselinePath = join(tmpdir(), `writing-framework-baseline-${Date.now()}.jsonl`)
    await writeFile(baselinePath, '{}\n', 'utf8')
    const baseArgs = [
      '--input',
      resolve('src/grading-evals/fixtures/writing-framework-cases.json'),
      '--output',
      resolve('src/grading-evals/output/framework-judge-model-test.jsonl'),
      '--baseline-runs',
      baselinePath,
      '--models',
      'gpt-4o-mini',
      '--provider-base-url',
      'https://api.openai.com/v1',
    ]

    await assert.rejects(
      () => runGradingEval(baseArgs, { OPENAI_API_KEY: 'test-key' }),
      /--judge-model/u,
    )
    await assert.rejects(
      () => runGradingEval([...baseArgs, '--judge-model', 'gpt-4o-mini'], { OPENAI_API_KEY: 'test-key' }),
      /must differ/u,
    )
    await rm(baselinePath, { force: true })
  })

  it('requires an explicit provider endpoint for live framework cases', async () => {
    const baselinePath = join(tmpdir(), `writing-framework-provider-${Date.now()}.jsonl`)
    await writeFile(baselinePath, '{}\n', 'utf8')

    await assert.rejects(
      () => runGradingEval([
        '--input', resolve('src/grading-evals/fixtures/writing-framework-cases.json'),
        '--output', resolve('src/grading-evals/output/framework-provider-test.jsonl'),
        '--baseline-runs', baselinePath,
        '--models', 'gpt-4o-mini',
        '--judge-model', 'gpt-5.4-mini',
      ], { OPENAI_API_KEY: 'test-key' }),
      /--provider-base-url/u,
    )
    await rm(baselinePath, { force: true })
  })

  it('keeps eval OpenAI timeout aligned with production grading', () => {
    assert.equal(GRADING_EVAL_OPENAI_TIMEOUT_MS, GRADING_OPENAI_TIMEOUT_MS)
    assert.equal(GRADING_EVAL_OPENAI_MAX_RETRIES, GRADING_OPENAI_MAX_RETRIES)
  })
})
