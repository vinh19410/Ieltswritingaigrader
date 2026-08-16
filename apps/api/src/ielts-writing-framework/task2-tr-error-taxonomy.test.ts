import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TASK2_TR_ERROR_TYPES } from '@writebuddy/contracts';
import {
  TASK2_TR_ERROR_CODES,
  deriveTask2TrErrorCriterion,
  getTask2TrDefaultSeverity,
} from './task2-tr-error-taxonomy';

describe('TASK2_TR_ERROR_CODES', () => {
  it('contains exactly eight entries', () => {
    assert.equal(TASK2_TR_ERROR_CODES.length, 8);
  });

  it('all codes are unique and SCREAMING_SNAKE_CASE', () => {
    const codes = TASK2_TR_ERROR_CODES.map((entry) => entry.code);
    assert.equal(codes.length, new Set(codes).size, `Duplicate codes: ${codes}`);
    for (const code of codes) {
      assert.ok(/^[A-Z_]+$/.test(code), `Code not SCREAMING_SNAKE_CASE: ${code}`);
    }
  });

  it('stays in sync with the contracts enforcement membership list', () => {
    const appCodes = TASK2_TR_ERROR_CODES.map((entry) => entry.code);
    assert.deepEqual(
      [...appCodes].sort(),
      [...TASK2_TR_ERROR_TYPES].sort(),
      'apps/api taxonomy and contracts TASK2_TR_ERROR_TYPES must list the same codes',
    );
  });

  it('maps every code to the taskResponse criterion', () => {
    for (const entry of TASK2_TR_ERROR_CODES) {
      assert.equal(entry.criterion, 'taskResponse', `${entry.code} must map to taskResponse`);
    }
  });

  it('carries non-empty viLabel and descriptorAnchor for every code', () => {
    for (const entry of TASK2_TR_ERROR_CODES) {
      assert.ok(entry.viLabel, `${entry.code} missing viLabel`);
      assert.ok(entry.descriptorAnchor.includes('Band'), `${entry.code} anchor must reference a band`);
    }
  });

  it('assigns the intended default severity per code', () => {
    const expected: Record<string, string> = {
      PARTIAL_ADDRESS: 'critical',
      QUESTION_TYPE_MISMATCH: 'critical',
      POSITION_UNCLEAR: 'major',
      UNDERDEVELOPED_IDEA: 'major',
      UNSUPPORTED_CLAIM: 'major',
      IRRELEVANT_CONTENT: 'major',
      OVERGENERALIZATION: 'minor',
      OTHER_TR: 'low',
    };
    for (const entry of TASK2_TR_ERROR_CODES) {
      assert.equal(entry.defaultSeverity, expected[entry.code], `${entry.code} severity`);
    }
  });

  it('keeps OTHER_TR as the escape hatch with the lowest severity', () => {
    const other = TASK2_TR_ERROR_CODES.find((entry) => entry.code === 'OTHER_TR');
    assert.ok(other, 'OTHER_TR entry not found');
    assert.equal(other.defaultSeverity, 'low');
  });
});

describe('deriveTask2TrErrorCriterion', () => {
  it('returns taskResponse for a known TR code', () => {
    assert.equal(deriveTask2TrErrorCriterion('PARTIAL_ADDRESS'), 'taskResponse');
  });

  it('returns taskResponse for the OTHER_TR escape hatch', () => {
    assert.equal(deriveTask2TrErrorCriterion('OTHER_TR'), 'taskResponse');
  });

  it('returns null for a Task 1 taxonomy code leaking into Task 2', () => {
    assert.equal(deriveTask2TrErrorCriterion('MISSING_OVERVIEW'), null);
  });

  it('returns null for undefined or unknown codes', () => {
    assert.equal(deriveTask2TrErrorCriterion(undefined), null);
    assert.equal(deriveTask2TrErrorCriterion('NOPE_UNKNOWN'), null);
  });
});

describe('getTask2TrDefaultSeverity', () => {
  it('fills critical for partial address of the prompt', () => {
    assert.equal(getTask2TrDefaultSeverity('PARTIAL_ADDRESS'), 'critical');
  });

  it('fills minor for over-generalisation alone', () => {
    assert.equal(getTask2TrDefaultSeverity('OVERGENERALIZATION'), 'minor');
  });

  it('fills low for the OTHER_TR escape hatch', () => {
    assert.equal(getTask2TrDefaultSeverity('OTHER_TR'), 'low');
  });

  it('returns null for undefined or unknown codes', () => {
    assert.equal(getTask2TrDefaultSeverity(undefined), null);
    assert.equal(getTask2TrDefaultSeverity('SVA'), null);
  });
});
