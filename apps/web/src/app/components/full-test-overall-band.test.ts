import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fullTestOverallBand, roundToNearestHalf } from './full-test-overall-band';

describe('fullTestOverallBand', () => {
  it('weights Task 2 double Task 1', () => {
    // (6 + 2*7) / 3 = 6.666… → 6.5
    assert.equal(fullTestOverallBand(6, 7), 6.5);
    // (7 + 2*6) / 3 = 6.333… → 6.5
    assert.equal(fullTestOverallBand(7, 6), 6.5);
    // equal bands stay equal
    assert.equal(fullTestOverallBand(6.5, 6.5), 6.5);
    // (5 + 2*8) / 3 = 7
    assert.equal(fullTestOverallBand(5, 8), 7);
    // An unanswered Task 1 is band 0 while Task 2 keeps its official double weight.
    assert.equal(fullTestOverallBand(0, 6), 4);
    // An unanswered Task 2 still contributes band 0 at double weight.
    assert.equal(fullTestOverallBand(6, 0), 2);
  });

  it('roundToNearestHalf supports half-band steps', () => {
    assert.equal(roundToNearestHalf(6.24), 6);
    assert.equal(roundToNearestHalf(6.25), 6.5);
    assert.equal(roundToNearestHalf(6.75), 7);
  });
});
