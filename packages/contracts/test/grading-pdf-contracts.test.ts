import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  emailGradingReportRequestSchema,
  ensureGradingPdfRequestSchema,
  ensureGradingPdfResponseSchema,
} from '../src/grading-pdf-contracts.ts'
import { pdfExportDocumentSchema } from '../src/grading-pdf-document-contracts.ts'

const minimalDocument = {
  mode: 'single' as const,
  brand: 'WriteBuddy',
  exportedAtIso: '2026-07-25T00:00:00.000Z',
  title: 'IELTS Writing Study Report',
  sections: [
    {
      taskKey: 'single' as const,
      taskLabel: 'Task 2',
      criteria: [],
      topErrors: [],
    },
  ],
  disclaimer: 'Reference only.',
}

describe('grading pdf document contract', () => {
  it('accepts a minimal single-task document', () => {
    const parsed = pdfExportDocumentSchema.parse(minimalDocument)
    assert.equal(parsed.mode, 'single')
    assert.equal(parsed.sections.length, 1)
    assert.equal(parsed.overallBand, undefined)
  })

  it('accepts a full-test document with null task bands', () => {
    const parsed = pdfExportDocumentSchema.parse({
      ...minimalDocument,
      mode: 'full-test',
      task1Band: 6.5,
      task2Band: null,
      sections: [
        { taskKey: 'task1', taskLabel: 'Task 1', criteria: [], topErrors: [] },
        {
          taskKey: 'task2',
          taskLabel: 'Task 2',
          unavailable: true,
          unavailableReason: 'No response',
          criteria: [],
          topErrors: [],
        },
      ],
    })
    assert.equal(parsed.task2Band, null)
    assert.equal(parsed.sections[1]?.unavailable, true)
  })

  it('rejects an unknown task key', () => {
    const parsed = pdfExportDocumentSchema.safeParse({
      ...minimalDocument,
      sections: [{ taskKey: 'task3', taskLabel: 'Task 3', criteria: [], topErrors: [] }],
    })
    assert.equal(parsed.success, false)
  })
})

describe('grading pdf api contracts', () => {
  it('accepts both scope types', () => {
    assert.equal(
      ensureGradingPdfRequestSchema.parse({ scopeType: 'submission', scopeId: 'abc' }).scopeType,
      'submission',
    )
    assert.equal(
      emailGradingReportRequestSchema.parse({ scopeType: 'full-test', scopeId: 'abc' }).scopeType,
      'full-test',
    )
  })

  it('rejects a missing or empty scope id', () => {
    assert.equal(ensureGradingPdfRequestSchema.safeParse({ scopeType: 'submission' }).success, false)
    assert.equal(
      ensureGradingPdfRequestSchema.safeParse({ scopeType: 'submission', scopeId: '' }).success,
      false,
    )
  })

  it('rejects an unknown scope type', () => {
    assert.equal(
      emailGradingReportRequestSchema.safeParse({ scopeType: 'essay', scopeId: 'abc' }).success,
      false,
    )
  })

  it('allows a pending ensure response without a public url', () => {
    const parsed = ensureGradingPdfResponseSchema.parse({ status: 'pending' })
    assert.equal(parsed.publicUrl, undefined)
  })
})