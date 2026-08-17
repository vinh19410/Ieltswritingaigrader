import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeCost } from './model-pricing';

describe('computeCost', () => {
  it('prices deepseek-v4-flash at official off-peak miss rates', () => {
    assert.equal(computeCost('deepseek-v4-flash', 1_000_000, 1_000_000), 0.88);
  });

  it('returns 0 for an unknown model', () => {
    assert.equal(computeCost('unknown-model', 1_000_000, 1_000_000), 0);
  });
});
