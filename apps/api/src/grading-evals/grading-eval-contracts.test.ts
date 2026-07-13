import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  gradingEvalModelOutputSchema,
  gradingEvalTargetSchema,
} from './grading-eval-contracts';

const criteria = (band: number) => ({
  band,
  description: 'Description.',
  strengths: ['Strength.'],
  weaknesses: ['Weakness.'],
  suggestions: ['Suggestion.'],
});

describe('grading eval score contracts', () => {
  it('keeps half-band teacher targets valid', () => {
    assert.equal(gradingEvalTargetSchema.safeParse({
      overallBand: 5.5,
      taskResponse: 5.5,
      coherenceCohesion: 6,
      lexicalResource: 5.5,
      grammaticalRange: 5,
    }).success, true);
  });

  it('rejects half-band newly generated criteria', () => {
    assert.equal(gradingEvalModelOutputSchema.safeParse({
      overallBand: 5.5,
      taskResponse: criteria(5.5),
      coherenceCohesion: criteria(6),
      lexicalResource: criteria(6),
      grammaticalRange: criteria(5),
      errors: [],
    }).success, false);
  });
});
