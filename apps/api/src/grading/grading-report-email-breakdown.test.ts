import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PdfExportDocument } from '@writebuddy/contracts';
import { buildGradingReportEmailBreakdown } from './grading-report-email-breakdown';

function criterion(label: string, band: number) {
  return { key: label, label, band, description: '', strengths: [], weaknesses: [], suggestions: [] };
}

function baseDocument(overrides: Partial<PdfExportDocument>): PdfExportDocument {
  return {
    mode: 'single',
    brand: 'WriteBuddy',
    exportedAtIso: '2026-07-25T10:00:00.000Z',
    title: 'Báo cáo',
    sections: [],
    disclaimer: 'reference only',
    ...overrides,
  } as PdfExportDocument;
}

describe('buildGradingReportEmailBreakdown', () => {
  it('returns the four criterion bands for a single essay', () => {
    const document = baseDocument({
      mode: 'single',
      sections: [
        {
          taskKey: 'single',
          taskLabel: 'Task 2',
          criteria: [
            criterion('Task Response', 6.5),
            criterion('Coherence & Cohesion', 6),
            criterion('Lexical Resource', 7),
            criterion('Grammatical Range & Accuracy', 6.5),
          ],
          topErrors: [],
        },
      ],
    });

    assert.deepEqual(buildGradingReportEmailBreakdown(document), [
      { label: 'Task Response', band: 6.5 },
      { label: 'Coherence & Cohesion', band: 6 },
      { label: 'Lexical Resource', band: 7 },
      { label: 'Grammatical Range & Accuracy', band: 6.5 },
    ]);
  });

  it('reports one band per task for a full test instead of eight criteria', () => {
    const document = baseDocument({ mode: 'full-test', task1Band: 6, task2Band: 7 });

    assert.deepEqual(buildGradingReportEmailBreakdown(document), [
      { label: 'Task 1', band: 6 },
      { label: 'Task 2', band: 7 },
    ]);
  });

  it('drops a full-test task that has no band', () => {
    const document = baseDocument({ mode: 'full-test', task1Band: 6, task2Band: null });

    assert.deepEqual(buildGradingReportEmailBreakdown(document), [{ label: 'Task 1', band: 6 }]);
  });

  it('returns nothing when a single essay has no section', () => {
    assert.deepEqual(buildGradingReportEmailBreakdown(baseDocument({ mode: 'single' })), []);
  });
});
