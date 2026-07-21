import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampUpgradedBandsToFloor,
  extractOriginalBandsFromGrading,
  type UpgradedBands,
} from './grading-rewrite-score-metadata';

const FLOOR: UpgradedBands = {
  taskResponse: 8,
  coherenceCohesion: 7.5,
  lexicalResource: 8,
  grammaticalRange: 7,
};

describe('clampUpgradedBandsToFloor', () => {
  it('raises each criterion below the floor to the floor', () => {
    const upgraded: UpgradedBands = {
      taskResponse: 7,
      coherenceCohesion: 8,
      lexicalResource: 6.5,
      grammaticalRange: 7,
    };

    const clamped = clampUpgradedBandsToFloor(upgraded, FLOOR);

    assert.deepEqual(clamped, {
      taskResponse: 8, // raised from 7
      coherenceCohesion: 8, // kept (above floor)
      lexicalResource: 8, // raised from 6.5
      grammaticalRange: 7, // equal to floor
    });
  });

  it('leaves bands unchanged when all already meet the floor', () => {
    const upgraded: UpgradedBands = {
      taskResponse: 8.5,
      coherenceCohesion: 8,
      lexicalResource: 8,
      grammaticalRange: 7.5,
    };

    assert.deepEqual(clampUpgradedBandsToFloor(upgraded, FLOOR), upgraded);
  });

  it('ceils legacy half-band floors so fresh upgraded scores remain integers', () => {
    const upgraded: UpgradedBands = {
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 8,
      grammaticalRange: 7,
    };

    assert.deepEqual(clampUpgradedBandsToFloor(upgraded, FLOOR), {
      taskResponse: 8,
      coherenceCohesion: 8,
      lexicalResource: 8,
      grammaticalRange: 7,
    });
  });
});

describe('extractOriginalBandsFromGrading', () => {
  it('reads per-criterion bands off the grading document', () => {
    const grading = {
      taskResponse: { band: 8 },
      coherenceCohesion: { band: 7.5 },
      lexicalResource: { band: 8 },
      grammaticalRange: { band: 7 },
    };

    assert.deepEqual(extractOriginalBandsFromGrading(grading), FLOOR);
  });

  it('returns null when a criterion band is missing (legacy docs)', () => {
    const grading = {
      taskResponse: { band: 8 },
      coherenceCohesion: { band: 7.5 },
      lexicalResource: {},
      grammaticalRange: { band: 7 },
    };

    assert.equal(extractOriginalBandsFromGrading(grading), null);
  });

  it('returns null for non-object input', () => {
    assert.equal(extractOriginalBandsFromGrading(null), null);
    assert.equal(extractOriginalBandsFromGrading(undefined), null);
  });
});
