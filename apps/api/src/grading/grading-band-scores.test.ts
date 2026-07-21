import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateOverallBand } from './grading-band-scores';

describe('calculateOverallBand', () => {
  it('derives the nearest half-band from four criterion scores', () => {
    assert.equal(calculateOverallBand({
      taskResponse: 5,
      coherenceCohesion: 6,
      lexicalResource: 6,
      grammaticalRange: 5,
    }), 5.5);
    assert.equal(calculateOverallBand({
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 7,
      grammaticalRange: 8,
    }), 7.5);
    assert.equal(calculateOverallBand({
      taskResponse: 8,
      coherenceCohesion: 8,
      lexicalResource: 8,
      grammaticalRange: 9,
    }), 8.5);
  });
});
