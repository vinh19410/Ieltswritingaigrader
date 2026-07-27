import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GrammarError, GrammarErrorExample } from '@writebuddy/contracts';
import { gradingResponseSchema, sharedGradingResultSchema } from '@writebuddy/contracts';
import {
  dedupeAlignedGrammarErrors,
  filterErrorsByBand,
  applyTask1ErrorCriterionDerivation,
} from './grading-error-normalization';

function example(
  text: string,
  criterion: GrammarError['examples'][number]['criterion'],
  overrides?: Partial<GrammarErrorExample>,
): GrammarErrorExample {
  return {
    text,
    correction: `${text} corrected`,
    explanation: `${text} explanation`,
    criterion,
    ...overrides,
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

  it('prefers highest severity when same span appears multiple times', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 2,
        examples: [
          example('technology help us', 'grammaticalRange', {
            severity: 'minor',
            correction: 'minor rewrite',
            explanation: 'minor explanation',
          }),
          example('work more efficiently', 'lexicalResource'),
        ],
      },
      {
        category: 'Duplicate',
        count: 1,
        examples: [
          example('technology help us', 'grammaticalRange', {
            severity: 'critical',
            correction: 'critical rewrite',
            explanation: 'critical explanation',
            instructorGuidance: 'critical guidance',
          }),
        ],
      },
    ]);

    assert.equal(normalized.length, 1);
    const grammarExamples = normalized.find((c) => c.category === 'Grammar')?.examples;
    assert.equal(grammarExamples?.length, 2);
    // The whole winning occurrence survives, not just its severity level
    assert.equal(grammarExamples?.[0]?.severity, 'critical');
    assert.equal(grammarExamples?.[0]?.correction, 'critical rewrite');
    assert.equal(grammarExamples?.[0]?.explanation, 'critical explanation');
    assert.equal(grammarExamples?.[0]?.instructorGuidance, 'critical guidance');
  });

  it('keeps entry with severity over one without when deduping', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 1,
        examples: [
          example('technology help us', 'grammaticalRange', { correction: 'unranked rewrite' }),
        ],
      },
      {
        category: 'Duplicate',
        count: 1,
        examples: [
          example('technology help us', 'grammaticalRange', {
            severity: 'major',
            correction: 'major rewrite',
          }),
        ],
      },
    ]);

    assert.equal(normalized.length, 1);
    assert.equal(normalized[0]?.examples.length, 1);
    assert.equal(normalized[0]?.examples[0]?.severity, 'major');
    assert.equal(normalized[0]?.examples[0]?.correction, 'major rewrite');
  });

  it('keeps the first occurrence intact when severities tie', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 1,
        examples: [
          example('technology help us', 'grammaticalRange', {
            severity: 'major',
            correction: 'first rewrite',
          }),
        ],
      },
      {
        category: 'Duplicate',
        count: 1,
        examples: [
          example('technology help us', 'lexicalResource', {
            severity: 'major',
            correction: 'second rewrite',
          }),
        ],
      },
    ]);

    assert.equal(normalized.length, 1);
    assert.equal(normalized[0]?.examples[0]?.correction, 'first rewrite');
    assert.equal(normalized[0]?.examples[0]?.criterion, 'grammaticalRange');
  });

  it('recomputes count after severity-based dedupe', () => {
    const normalized = dedupeAlignedGrammarErrors([
      {
        category: 'Grammar',
        count: 3,
        examples: [
          example('technology help us', 'grammaticalRange', { severity: 'minor' }),
          example('work more efficiently', 'lexicalResource'),
          example('and is', 'grammaticalRange', {
            severity: 'critical',
            correction: 'critical rewrite',
          }),
        ],
      },
      {
        category: 'Duplicate',
        count: 2,
        examples: [
          example('technology help us', 'grammaticalRange', {
            severity: 'major',
            correction: 'major rewrite',
          }),
          example('and is', 'grammaticalRange', { severity: 'minor' }),
        ],
      },
    ]);

    assert.equal(normalized.length, 1);
    const grammar = normalized.find((c) => c.category === 'Grammar');
    assert.equal(grammar?.count, 3);
    assert.equal(grammar?.examples[0]?.severity, 'major');
    assert.equal(grammar?.examples[0]?.correction, 'major rewrite');
    // A later category's lower-severity duplicate must not displace the earlier winner
    assert.equal(grammar?.examples[2]?.severity, 'critical');
    assert.equal(grammar?.examples[2]?.correction, 'critical rewrite');
  });
});

describe('filterErrorsByBand', () => {
  it('drops minor and low severity at band 5.5', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 4,
        examples: [
          example('text1', 'grammaticalRange', { severity: 'critical' }),
          example('text2', 'grammaticalRange', { severity: 'major' }),
          example('text3', 'grammaticalRange', { severity: 'minor' }),
          example('text4', 'grammaticalRange', { severity: 'low' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 5.5);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.count, 2);
    assert.equal(filtered[0]?.examples.length, 2);
    assert.deepEqual(
      filtered[0]?.examples.map((e) => e.severity),
      ['critical', 'major'],
    );
  });

  it('drops minor and low severity at band 6.0 (boundary)', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 2,
        examples: [
          example('text1', 'grammaticalRange', { severity: 'major' }),
          example('text2', 'grammaticalRange', { severity: 'minor' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 6.0);
    assert.equal(filtered[0]?.count, 1);
    assert.equal(filtered[0]?.examples[0]?.severity, 'major');
  });

  it('keeps all 4 levels at band 6.1 (boundary+)', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 4,
        examples: [
          example('text1', 'grammaticalRange', { severity: 'critical' }),
          example('text2', 'grammaticalRange', { severity: 'major' }),
          example('text3', 'grammaticalRange', { severity: 'minor' }),
          example('text4', 'grammaticalRange', { severity: 'low' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 6.1);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.count, 4);
    assert.equal(filtered[0]?.examples.length, 4);
  });

  it('keeps all levels at high bands', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 4,
        examples: [
          example('text1', 'grammaticalRange', { severity: 'critical' }),
          example('text2', 'grammaticalRange', { severity: 'major' }),
          example('text3', 'grammaticalRange', { severity: 'minor' }),
          example('text4', 'grammaticalRange', { severity: 'low' }),
        ],
      },
    ];

    for (const band of [6.5, 7.0, 8.5, 9.0]) {
      const filtered = filterErrorsByBand(errors, band);
      assert.equal(filtered[0]?.count, 4, `Failed at band ${band}`);
    }
  });

  it('keeps errors with no severity at band 5.5 (always kept)', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 2,
        examples: [
          example('text_no_severity', 'grammaticalRange'),
          example('text_minor', 'grammaticalRange', { severity: 'minor' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 5.5);
    assert.equal(filtered[0]?.count, 1);
    assert.equal(filtered[0]?.examples[0]?.text, 'text_no_severity');
    assert.equal(filtered[0]?.examples[0]?.severity, undefined);
  });

  it('drops empty categories after filtering', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 2,
        examples: [
          example('text1', 'grammaticalRange', { severity: 'minor' }),
          example('text2', 'grammaticalRange', { severity: 'low' }),
        ],
      },
      {
        category: 'Lexical',
        count: 1,
        examples: [
          example('text3', 'lexicalResource', { severity: 'critical' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 5.5);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.category, 'Lexical');
  });

  it('returns empty array when all categories empty after filter', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 2,
        examples: [
          example('text1', 'grammaticalRange', { severity: 'minor' }),
          example('text2', 'grammaticalRange', { severity: 'low' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 5.5);
    assert.equal(filtered.length, 0);
  });

  it('handles mix of legacy (no severity) and new (with severity)', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 3,
        examples: [
          example('legacy_no_sev', 'grammaticalRange'),
          example('minor_err', 'grammaticalRange', { severity: 'minor' }),
          example('critical_err', 'grammaticalRange', { severity: 'critical' }),
        ],
      },
    ];

    const filtered = filterErrorsByBand(errors, 5.5);
    assert.equal(filtered[0]?.count, 2);
    const texts = filtered[0]?.examples.map((e) => e.text);
    assert.ok(texts?.includes('legacy_no_sev'));
    assert.ok(texts?.includes('critical_err'));
  });
});

describe('applyTask1ErrorCriterionDerivation', () => {
  it('overrides criterion when errorType is known', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 1,
        examples: [
          example('text', 'lexicalResource', { errorType: 'SVA' }),
        ],
      },
    ];

    const derived = applyTask1ErrorCriterionDerivation(errors);
    assert.equal(derived[0]?.examples[0]?.criterion, 'grammaticalRange');
  });

  it('preserves model criterion when errorType is undefined', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 1,
        examples: [
          example('text', 'grammaticalRange'),
        ],
      },
    ];

    const derived = applyTask1ErrorCriterionDerivation(errors);
    assert.equal(derived[0]?.examples[0]?.criterion, 'grammaticalRange');
  });

  it('preserves model criterion when errorType is unknown', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 1,
        examples: [
          example('text', 'taskResponse', { errorType: 'UNKNOWN_TYPE' }),
        ],
      },
    ];

    const derived = applyTask1ErrorCriterionDerivation(errors);
    assert.equal(derived[0]?.examples[0]?.criterion, 'taskResponse');
  });

  it('fills missing severity from taxonomy defaultSeverity', () => {
    const errors: GrammarError[] = [
      {
        category: 'SVA',
        count: 1,
        examples: [
          {
            text: 'the chart show',
            correction: 'the chart shows',
            explanation: 'Chủ ngữ số ít.',
            criterion: 'taskResponse',
            errorType: 'SVA',
          },
        ],
      },
    ];

    const derived = applyTask1ErrorCriterionDerivation(errors);
    assert.equal(derived[0]!.examples[0]!.severity, 'critical');
    assert.equal(derived[0]!.examples[0]!.criterion, 'grammaticalRange');
  });

  it('does not override model-provided severity with taxonomy default', () => {
    const errors: GrammarError[] = [
      {
        category: 'SVA',
        count: 1,
        examples: [
          {
            text: 'the chart show',
            correction: 'the chart shows',
            explanation: 'Chủ ngữ số ít.',
            criterion: 'grammaticalRange',
            errorType: 'SVA',
            severity: 'major',
          },
        ],
      },
    ];

    const derived = applyTask1ErrorCriterionDerivation(errors);
    assert.equal(derived[0]!.examples[0]!.severity, 'major');
  });

  it('never produces undefined criterion', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 3,
        examples: [
          example('text1', 'grammaticalRange', { errorType: 'SVA' }),
          example('text2', 'coherenceCohesion'),
          example('text3', 'lexicalResource', { errorType: 'UNKNOWN' }),
        ],
      },
    ];

    const derived = applyTask1ErrorCriterionDerivation(errors);
    for (const err of derived) {
      for (const ex of err.examples) {
        assert.ok(ex.criterion !== undefined, `Undefined criterion in ${JSON.stringify(ex)}`);
      }
    }
  });
});

describe('backward compatibility', () => {
  it('parses legacy error (no severity, no errorType) via gradingResponseSchema', () => {
    const legacyGradingResult = {
      overallBand: 6.0,
      taskResponse: {
        band: 6.0,
        description: 'adequate task response',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      coherenceCohesion: {
        band: 6.0,
        description: 'adequate coherence',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      lexicalResource: {
        band: 6.0,
        description: 'adequate vocabulary',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      grammaticalRange: {
        band: 6.0,
        description: 'adequate grammar',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      essay: {
        content: 'sample essay',
        question: 'sample question',
        task: 'task1',
        type: 'table',
      },
      errors: [
        {
          category: 'Grammar',
          count: 1,
          examples: [
            {
              text: 'old error',
              correction: 'corrected',
              explanation: 'why',
              criterion: 'grammaticalRange',
            },
          ],
        },
      ],
    };

    const result = gradingResponseSchema.safeParse(legacyGradingResult);
    assert.ok(result.success, `Legacy parse failed: ${JSON.stringify(result.error)}`);
  });

  it('parses legacy error via sharedGradingResultSchema.strict()', () => {
    const legacySharedResult = {
      overallBand: 6.0,
      taskResponse: {
        band: 6.0,
        description: 'adequate task response',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      coherenceCohesion: {
        band: 6.0,
        description: 'adequate coherence',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      lexicalResource: {
        band: 6.0,
        description: 'adequate vocabulary',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      grammaticalRange: {
        band: 6.0,
        description: 'adequate grammar',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      errors: [
        {
          category: 'Grammar',
          count: 1,
          examples: [
            {
              text: 'old error',
              correction: 'corrected',
              explanation: 'why',
              criterion: 'grammaticalRange',
            },
          ],
        },
      ],
    };

    const result = sharedGradingResultSchema.safeParse(legacySharedResult);
    assert.ok(result.success, `Legacy strict parse failed: ${JSON.stringify(result.error)}`);
  });

  it('parses new error with severity and errorType', () => {
    const newGradingResult = {
      overallBand: 6.5,
      taskResponse: {
        band: 6,
        description: 'good task response',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      coherenceCohesion: {
        band: 6,
        description: 'good coherence',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      lexicalResource: {
        band: 6.5,
        description: 'good vocabulary',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      grammaticalRange: {
        band: 6.5,
        description: 'good grammar',
        strengths: [],
        weaknesses: [],
        suggestions: [],
      },
      essay: {
        content: 'sample essay',
        question: 'sample question',
        task: 'task1',
        type: 'table',
      },
      errors: [
        {
          category: 'Grammar',
          count: 1,
          examples: [
            {
              text: 'new error',
              correction: 'corrected',
              explanation: 'why',
              criterion: 'grammaticalRange',
              severity: 'critical',
              errorType: 'SVA',
            },
          ],
        },
      ],
    };

    const result = gradingResponseSchema.safeParse(newGradingResult);
    assert.ok(result.success, `New format parse failed: ${JSON.stringify(result.error)}`);
  });
});
