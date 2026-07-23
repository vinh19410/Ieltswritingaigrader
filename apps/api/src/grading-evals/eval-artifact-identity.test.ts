import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createFrameworkGradingCaseSetHash,
} from './eval-artifact-identity';
import { loadWritingFrameworkEvalCases } from './load-grading-eval-cases';

describe('framework grading case-set identity', () => {
  it('matches the full framework fixture to its grading-only baseline fixture', async () => {
    const frameworkCases = await loadWritingFrameworkEvalCases(
      'src/grading-evals/fixtures/writing-framework-cases.json',
    );
    const baselineCases = await loadWritingFrameworkEvalCases(
      'src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json',
    );

    assert.equal(
      createFrameworkGradingCaseSetHash(frameworkCases),
      createFrameworkGradingCaseSetHash(baselineCases),
    );
  });
});
