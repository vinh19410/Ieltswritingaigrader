import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inlineErrorCriterionSchema } from '@writebuddy/contracts';
import {
  TASK1_ERROR_TAXONOMY,
  deriveErrorCriterion,
  getDefaultSeverity,
  ERROR_SEVERITY_RANK,
} from './task1-error-taxonomy';

describe('TASK1_ERROR_TAXONOMY', () => {
  it('exports a non-empty array', () => {
    assert.ok(Array.isArray(TASK1_ERROR_TAXONOMY));
    assert.ok(TASK1_ERROR_TAXONOMY.length > 0);
  });

  it('contains exactly 23 entries', () => {
    assert.equal(TASK1_ERROR_TAXONOMY.length, 23);
  });

  it('every entry has all required fields with no empty strings', () => {
    for (const entry of TASK1_ERROR_TAXONOMY) {
      assert.ok(entry.code, `Entry missing code: ${JSON.stringify(entry)}`);
      assert.ok(entry.criterion, `Entry missing criterion: ${JSON.stringify(entry)}`);
      assert.ok(entry.defaultSeverity, `Entry missing defaultSeverity: ${JSON.stringify(entry)}`);
      assert.ok(entry.descriptorAnchor, `Entry missing descriptorAnchor: ${JSON.stringify(entry)}`);
      assert.ok(entry.viLabel, `Entry missing viLabel: ${JSON.stringify(entry)}`);

      assert.ok(typeof entry.code === 'string');
      assert.ok(typeof entry.criterion === 'string');
      assert.ok(typeof entry.defaultSeverity === 'string');
      assert.ok(typeof entry.descriptorAnchor === 'string');
      assert.ok(typeof entry.viLabel === 'string');
    }
  });

  it('all codes are unique', () => {
    const codes = TASK1_ERROR_TAXONOMY.map((e) => e.code);
    const uniqueCodes = new Set(codes);
    assert.equal(codes.length, uniqueCodes.size, `Duplicate codes found: ${codes}`);
  });

  it('all codes are SCREAMING_SNAKE_CASE', () => {
    for (const entry of TASK1_ERROR_TAXONOMY) {
      assert.ok(
        /^[A-Z_]+$/.test(entry.code),
        `Code not SCREAMING_SNAKE_CASE: ${entry.code}`,
      );
    }
  });

  it('all criteria are valid InlineErrorCriterion enum values', () => {
    const validCriteria = new Set(['taskResponse', 'coherenceCohesion', 'lexicalResource', 'grammaticalRange']);
    for (const entry of TASK1_ERROR_TAXONOMY) {
      assert.ok(
        validCriteria.has(entry.criterion),
        `Invalid criterion: ${entry.criterion} for code ${entry.code}`,
      );
      // Also validate via schema
      const result = inlineErrorCriterionSchema.safeParse(entry.criterion);
      assert.ok(result.success, `Criterion ${entry.criterion} fails schema: ${JSON.stringify(result.error)}`);
    }
  });

  it('all criteria are represented in taxonomy (covers all 4)', () => {
    const criteria = new Set(TASK1_ERROR_TAXONOMY.map((e) => e.criterion));
    const required: Array<'taskResponse' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'> = [
      'taskResponse',
      'coherenceCohesion',
      'lexicalResource',
      'grammaticalRange',
    ];
    for (const criterion of required) {
      assert.ok(criteria.has(criterion), `Missing criterion: ${criterion}`);
    }
  });

  it('all defaultSeverity values are valid', () => {
    const validSeverities = new Set(['critical', 'major', 'minor', 'low']);
    for (const entry of TASK1_ERROR_TAXONOMY) {
      assert.ok(
        validSeverities.has(entry.defaultSeverity),
        `Invalid severity: ${entry.defaultSeverity} for code ${entry.code}`,
      );
    }
  });

  it('includes OTHER with low default severity', () => {
    const otherEntry = TASK1_ERROR_TAXONOMY.find((e) => e.code === 'OTHER');
    assert.ok(otherEntry, 'OTHER entry not found in taxonomy');
    assert.equal(otherEntry.defaultSeverity, 'low', 'OTHER should have low severity');
  });

  it('includes COMPARISON_STRUCTURE mapped to grammaticalRange with major severity', () => {
    const entry = TASK1_ERROR_TAXONOMY.find((e) => e.code === 'COMPARISON_STRUCTURE');
    assert.ok(entry, 'COMPARISON_STRUCTURE entry not found in taxonomy');
    assert.equal(entry.criterion, 'grammaticalRange');
    assert.equal(entry.defaultSeverity, 'major');
    assert.ok(entry.descriptorAnchor.includes('Band'));
  });

  const TASK_ACHIEVEMENT_ADDITIONS: Array<{
    code: string;
    defaultSeverity: 'critical' | 'major' | 'minor' | 'low';
    anchorFragment: string;
  }> = [
    {
      code: 'MECHANICAL_RECOUNT',
      defaultSeverity: 'major',
      anchorFragment: 'The recounting of detail is mainly mechanical',
    },
    {
      code: 'NO_DATA_SUPPORT',
      defaultSeverity: 'major',
      anchorFragment: 'There may be no data to support the description',
    },
    {
      code: 'WEAK_OVERVIEW',
      defaultSeverity: 'major',
      anchorFragment: 'clear overview',
    },
    {
      code: 'INCOMPLETE_OVERVIEW',
      defaultSeverity: 'minor',
      anchorFragment: 'A relevant overview is attempted',
    },
    {
      code: 'IRRELEVANT_DETAIL',
      defaultSeverity: 'minor',
      anchorFragment: 'areas of detail',
    },
    {
      code: 'FORMAT_INAPPROPRIATE',
      defaultSeverity: 'major',
      anchorFragment: 'The format may be inappropriate in places',
    },
  ];

  it('includes all six Task Achievement additions mapped to taskResponse', () => {
    for (const addition of TASK_ACHIEVEMENT_ADDITIONS) {
      const entry = TASK1_ERROR_TAXONOMY.find((e) => e.code === addition.code);
      assert.ok(entry, `${addition.code} entry not found in taxonomy`);
      assert.equal(entry.criterion, 'taskResponse', `${addition.code} must map to taskResponse`);
      assert.equal(entry.defaultSeverity, addition.defaultSeverity, `${addition.code} severity`);
      assert.ok(entry.viLabel, `${addition.code} missing viLabel`);
      assert.ok(
        entry.descriptorAnchor.includes(addition.anchorFragment),
        `${addition.code} anchor must contain verbatim "${addition.anchorFragment}"`,
      );
    }
  });

  it('keeps OTHER as the last taxonomy entry (escape hatch after all concrete codes)', () => {
    const lastEntry = TASK1_ERROR_TAXONOMY[TASK1_ERROR_TAXONOMY.length - 1];
    assert.equal(lastEntry.code, 'OTHER');
  });

  it('descriptorAnchor references band descriptors', () => {
    for (const entry of TASK1_ERROR_TAXONOMY) {
      assert.ok(
        entry.descriptorAnchor.includes('Band'),
        `descriptorAnchor missing Band reference: ${entry.descriptorAnchor}`,
      );
    }
  });
});

describe('deriveErrorCriterion', () => {
  it('returns mapped criterion for known error type', () => {
    // SVA (subject-verb agreement) should map to grammaticalRange
    const result = deriveErrorCriterion('SVA');
    assert.equal(result, 'grammaticalRange');
  });

  it('returns taskResponse for mechanical recount code', () => {
    assert.equal(deriveErrorCriterion('MECHANICAL_RECOUNT'), 'taskResponse');
  });

  it('returns taskResponse for every Task Achievement addition code', () => {
    const additionCodes = [
      'NO_DATA_SUPPORT',
      'WEAK_OVERVIEW',
      'INCOMPLETE_OVERVIEW',
      'IRRELEVANT_DETAIL',
      'FORMAT_INAPPROPRIATE',
    ];
    for (const code of additionCodes) {
      assert.equal(deriveErrorCriterion(code), 'taskResponse', `${code} must derive taskResponse`);
    }
  });

  it('returns null for undefined errorType', () => {
    const result = deriveErrorCriterion(undefined);
    assert.equal(result, null);
  });

  it('returns null for unknown error type', () => {
    const result = deriveErrorCriterion('NOPE_UNKNOWN');
    assert.equal(result, null);
  });

  it('returns correct criterion for multiple known types', () => {
    const testCases = [
      { code: 'TENSE', expectedCriterion: 'grammaticalRange' },
      { code: 'ARTICLE', expectedCriterion: 'grammaticalRange' },
      { code: 'SPELLING', expectedCriterion: 'lexicalResource' },
      { code: 'WORD_CHOICE', expectedCriterion: 'lexicalResource' },
      { code: 'COMPARISON_STRUCTURE', expectedCriterion: 'grammaticalRange' },
    ];
    for (const tc of testCases) {
      const result = deriveErrorCriterion(tc.code);
      assert.equal(
        result,
        tc.expectedCriterion,
        `Expected ${tc.code} -> ${tc.expectedCriterion}, got ${result}`,
      );
    }
  });
});

describe('getDefaultSeverity', () => {
  it('returns default severity for known error type', () => {
    const result = getDefaultSeverity('SVA');
    assert.ok(result !== null && ['critical', 'major', 'minor', 'low'].includes(result));
  });

  it('returns null for undefined errorType', () => {
    const result = getDefaultSeverity(undefined);
    assert.equal(result, null);
  });

  it('returns null for unknown error type', () => {
    const result = getDefaultSeverity('NOPE_UNKNOWN');
    assert.equal(result, null);
  });

  it('returns low severity for OTHER', () => {
    const result = getDefaultSeverity('OTHER');
    assert.equal(result, 'low');
  });

  it('returns major for COMPARISON_STRUCTURE', () => {
    const result = getDefaultSeverity('COMPARISON_STRUCTURE');
    assert.equal(result, 'major');
  });

  it('returns major for no data support code', () => {
    assert.equal(getDefaultSeverity('NO_DATA_SUPPORT'), 'major');
  });

  it('returns major for mechanical recount code', () => {
    assert.equal(getDefaultSeverity('MECHANICAL_RECOUNT'), 'major');
  });

  it('returns minor for incomplete overview code', () => {
    assert.equal(getDefaultSeverity('INCOMPLETE_OVERVIEW'), 'minor');
  });

  it('returns major for inappropriate format code', () => {
    assert.equal(getDefaultSeverity('FORMAT_INAPPROPRIATE'), 'major');
  });
});

describe('ERROR_SEVERITY_RANK', () => {
  it('defines all severity levels', () => {
    assert.ok(ERROR_SEVERITY_RANK.critical !== undefined);
    assert.ok(ERROR_SEVERITY_RANK.major !== undefined);
    assert.ok(ERROR_SEVERITY_RANK.minor !== undefined);
    assert.ok(ERROR_SEVERITY_RANK.low !== undefined);
  });

  it('enforces strict ordering: critical < major < minor < low', () => {
    assert.ok(ERROR_SEVERITY_RANK.critical < ERROR_SEVERITY_RANK.major);
    assert.ok(ERROR_SEVERITY_RANK.major < ERROR_SEVERITY_RANK.minor);
    assert.ok(ERROR_SEVERITY_RANK.minor < ERROR_SEVERITY_RANK.low);
  });

  it('uses consistent numeric values (0,1,2,3)', () => {
    assert.equal(ERROR_SEVERITY_RANK.critical, 0);
    assert.equal(ERROR_SEVERITY_RANK.major, 1);
    assert.equal(ERROR_SEVERITY_RANK.minor, 2);
    assert.equal(ERROR_SEVERITY_RANK.low, 3);
  });
});
