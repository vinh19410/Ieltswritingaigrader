import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GrammarError } from '@writebuddy/contracts';
import { dedupeAlignedGrammarErrors } from './grading-error-normalization';

function example(text: string, criterion: GrammarError['examples'][number]['criterion']) {
  return {
    text,
    correction: `${text} corrected`,
    explanation: `${text} explanation`,
    criterion,
  };
}

describe('dedupeAlignedGrammarErrors', () => {
  it('keeps the first aligned span across categories and criteria', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 2,
        examples: [
          example('technology help us', 'grammaticalRange'),
          example('work more efficiently', 'lexicalResource'),
        ],
      },
      {
        category: 'Lexical Resource',
        count: 1,
        examples: [
          example('technology help us', 'lexicalResource'),
        ],
      },
    ]);

    assert.equal(normalized.length, 1);
    assert.equal(normalized[0]?.count, 2);
    assert.deepEqual(
      normalized[0]?.examples.map((item) => item.text),
      ['technology help us', 'work more efficiently'],
    );
    assert.equal(normalized[0]?.examples[0]?.criterion, 'grammaticalRange');
  });

  it('collapses casing and whitespace variants of the same aligned span', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 3,
        examples: [
          example('  Technology   HELP us  ', 'grammaticalRange'),
          example('technology help us', 'lexicalResource'),
          example('technology\u00A0help us', 'taskResponse'),
        ],
      },
    ]);

    assert.equal(normalized.length, 1);
    assert.equal(normalized[0]?.count, 1);
    assert.equal(normalized[0]?.examples.length, 1);
    assert.equal(normalized[0]?.examples[0]?.criterion, 'grammaticalRange');
  });

  it('drops categories left empty after dedupe and recomputes counts', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 1,
        examples: [example('technology help us', 'grammaticalRange')],
      },
      {
        category: 'Duplicate',
        count: 1,
        examples: [example('technology help us', 'lexicalResource')],
      },
      {
        category: 'Task Response',
        count: 3,
        examples: [example('work more efficiently', 'taskResponse')],
      },
    ]);

    assert.deepEqual(normalized.map((category) => category.category), ['Grammar', 'Task Response']);
    assert.deepEqual(normalized.map((category) => category.count), [1, 1]);
  });
});
