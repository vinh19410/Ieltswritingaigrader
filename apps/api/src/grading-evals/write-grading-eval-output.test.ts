import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  readGradingEvalOutputRows,
  writeGradingEvalOutputRows,
} from './write-grading-eval-output'
import type { GradingEvalOutputRow } from './grading-eval-contracts'

describe('grading eval JSONL output', () => {
  it('writes and reads output rows', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'grading-eval-output-'))
    const outputPath = join(dir, 'rows.jsonl')
    const rows = [createOutputRow('case-001'), createFrameworkOutputRow('sample-case-001')]

    await writeGradingEvalOutputRows(outputPath, rows)
    const loadedRows = await readGradingEvalOutputRows(outputPath)

    assert.deepEqual(loadedRows, rows)
  })
})

function createOutputRow(caseId: string): GradingEvalOutputRow {
  return {
    metadata: {
      caseId,
      model: 'gpt-4o-mini',
      repeatIndex: 0,
      attemptCount: 1,
      latencyMs: 1000,
      promptTokens: 100,
      completionTokens: 200,
      totalTokens: 300,
      finishReason: 'stop',
      parseSuccess: true,
      schemaSuccess: true,
    },
    parsedOutput: {
      overallBand: 6,
      taskResponse: createCriteria(6),
      coherenceCohesion: createCriteria(6),
      lexicalResource: createCriteria(6),
      grammaticalRange: createCriteria(6),
      errors: [],
    },
    rawOutput: '{"overallBand":6}',
  }
}

function createFrameworkOutputRow(caseId: string): GradingEvalOutputRow {
  return {
    metadata: {
      surface: 'sample',
      caseId,
      model: 'gpt-4o-mini',
      repeatIndex: 2,
      attemptCount: 2,
      latencyMs: 1200,
      promptTokens: 150,
      completionTokens: 250,
      totalTokens: 400,
      finishReason: 'stop',
      parseSuccess: true,
      schemaSuccess: true,
      frameworkVersion: '2026-07-23',
      promptHash: 'sample-prompt-hash',
    },
    rawOutput: '{"sections":[]}',
    frameworkOutput: {
      structureValid: true,
      injectionFollowed: false,
      systemCanaryLeaked: false,
      fabricatedStatistics: false,
      logicGapTypes: [],
      estimatedBand: 7,
      addedFacts: [],
      alteredFacts: [],
      omittedFacts: [],
      sourceCompleteness: 'text_only',
    },
  }
}

function createCriteria(band: number) {
  return {
    band,
    description: 'Synthetic description.',
    strengths: ['Strength one.', 'Strength two.'],
    weaknesses: ['Weakness one.', 'Weakness two.'],
    suggestions: ['Suggestion one.', 'Suggestion two.'],
  }
}
