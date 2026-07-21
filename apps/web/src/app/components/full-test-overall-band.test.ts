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
  });

  it('roundToNearestHalf supports half-band steps', () => {
    assert.equal(roundToNearestHalf(6.24), 6);
    assert.equal(roundToNearestHalf(6.25), 6.5);
    assert.equal(roundToNearestHalf(6.75), 7);
  });
});
