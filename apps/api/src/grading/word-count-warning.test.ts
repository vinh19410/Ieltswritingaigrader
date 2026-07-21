import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildWordCountWarning,
  sanitizeStrengthsSummary,
  WORD_COUNT_THRESHOLDS,
} from './word-count-warning';

describe('buildWordCountWarning', () => {
  it('flags Task 1 under minimum', () => {
    const warning = buildWordCountWarning('task1', 149);
    assert.ok(warning);
    assert.equal(warning.status, 'under');
    assert.equal(warning.min, WORD_COUNT_THRESHOLDS.task1.min);
    assert.equal(warning.count, 149);
    assert.ok(warning.messageVi.length > 0);
    assert.equal(warning.max, undefined);
  });

  it('returns undefined at Task 1 min and max bounds', () => {
    assert.equal(buildWordCountWarning('task1', 150), undefined);
    assert.equal(buildWordCountWarning('task1', 220), undefined);
  });

  it('flags Task 1 over recommended max', () => {
    const warning = buildWordCountWarning('task1', 221);
    assert.ok(warning);
    assert.equal(warning.status, 'over');
    assert.equal(warning.max, WORD_COUNT_THRESHOLDS.task1.max);
    assert.equal(warning.count, 221);
  });

  it('flags Task 2 under and over boundaries', () => {
    const under = buildWordCountWarning('task2', 249);
    assert.ok(under);
    assert.equal(under.status, 'under');
    assert.equal(under.min, 250);

    assert.equal(buildWordCountWarning('task2', 250), undefined);
    assert.equal(buildWordCountWarning('task2', 340), undefined);

    const over = buildWordCountWarning('task2', 341);
    assert.ok(over);
    assert.equal(over.status, 'over');
    assert.equal(over.max, 340);
  });
});

describe('sanitizeStrengthsSummary', () => {
  it('accepts 5–7 non-empty strings', () => {
    const five = ['a', 'b', 'c', 'd', 'e'];
    assert.deepEqual(sanitizeStrengthsSummary(five), five);
    assert.equal(sanitizeStrengthsSummary([...five, 'f', 'g'])?.length, 7);
  });

  it('rejects wrong length or empty items', () => {
    assert.equal(sanitizeStrengthsSummary(['a', 'b', 'c', 'd']), undefined);
    assert.equal(sanitizeStrengthsSummary(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']), undefined);
    assert.equal(sanitizeStrengthsSummary(['a', 'b', 'c', 'd', '  ']), undefined);
    assert.equal(sanitizeStrengthsSummary(null), undefined);
  });
});
