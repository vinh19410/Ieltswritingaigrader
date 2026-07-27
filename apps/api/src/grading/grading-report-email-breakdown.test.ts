import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildGradingReportEmailBreakdown } from './grading-report-email-breakdown';

describe('buildGradingReportEmailBreakdown', () => {
  it('returns the four criterion bands for a single essay', () => {
    assert.deepEqual(
      buildGradingReportEmailBreakdown({
        mode: 'single',
        taskResponseBand: 6.5,
        coherenceCohesionBand: 6,
        lexicalResourceBand: 7,
        grammaticalRangeBand: 6.5,
      }),
      [
        { label: 'Task Response', band: 6.5 },
        { label: 'Coherence & Cohesion', band: 6 },
        { label: 'Lexical Resource', band: 7 },
        { label: 'Grammatical Range & Accuracy', band: 6.5 },
      ],
    );
  });

  it('reports one band per task for a full test instead of eight criteria', () => {
    assert.deepEqual(
      buildGradingReportEmailBreakdown({ mode: 'full-test', task1Band: 6, task2Band: 7 }),
      [
        { label: 'Task 1', band: 6 },
        { label: 'Task 2', band: 7 },
      ],
    );
  });

  it('drops a full-test task that has no band', () => {
    assert.deepEqual(
      buildGradingReportEmailBreakdown({ mode: 'full-test', task1Band: 6, task2Band: null }),
      [{ label: 'Task 1', band: 6 }],
    );
  });
});
