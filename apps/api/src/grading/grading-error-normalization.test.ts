import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GrammarError, GrammarErrorExample } from '@writebuddy/contracts';
import { alignGrammarErrorsToEssay, gradingResponseSchema, sharedGradingResultSchema } from '@writebuddy/contracts';
import {
  dedupeAlignedGrammarErrors,
  applyErrorCriterionDerivation,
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

describe('grading error pipeline keeps every severity at every band', () => {
  it('retains minor and low severity errors for a low-band essay', () => {
    const essay =
      'Firstly, the chart show a big rise. Many people is affected badly. It was a very good thing overall.';
    const aligned = alignGrammarErrorsToEssay(essay, [
      {
        category: 'Grammar',
        count: 4,
        examples: [
          example('the chart show', 'grammaticalRange', { severity: 'critical' }),
          example('Many people is affected', 'grammaticalRange', { severity: 'major' }),
          example('a very good thing', 'lexicalResource', { severity: 'minor' }),
          example('overall', 'coherenceCohesion', { severity: 'low' }),
        ],
      },
    ]);

    const result = dedupeAlignedGrammarErrors(aligned);
    const severities = result.flatMap((cat) => cat.examples.map((e) => e.severity));

    // No band-based filtering: every reported severity survives, including minor/low.
    assert.ok(severities.includes('minor'), 'minor severity must survive the pipeline');
    assert.ok(severities.includes('low'), 'low severity must survive the pipeline');
    assert.equal(severities.length, 4);
  });
});

describe('applyErrorCriterionDerivation', () => {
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

    const derived = applyErrorCriterionDerivation(errors, 'task1');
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

    const derived = applyErrorCriterionDerivation(errors, 'task1');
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

    const derived = applyErrorCriterionDerivation(errors, 'task1');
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

    const derived = applyErrorCriterionDerivation(errors, 'task1');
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

    const derived = applyErrorCriterionDerivation(errors, 'task1');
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

    const derived = applyErrorCriterionDerivation(errors, 'task1');
    for (const err of derived) {
      for (const ex of err.examples) {
        assert.ok(ex.criterion !== undefined, `Undefined criterion in ${JSON.stringify(ex)}`);
      }
    }
  });
});

describe('applyErrorCriterionDerivation task 2', () => {
  it('derives taskResponse and fills severity for a known TR code', () => {
    const errors: GrammarError[] = [
      {
        category: 'Task Response',
        count: 1,
        examples: [
          example('people all love technology', 'lexicalResource', {
            errorType: 'OVERGENERALIZATION',
          }),
        ],
      },
    ];

    const derived = applyErrorCriterionDerivation(errors, 'task2');
    assert.equal(derived[0]?.examples[0]?.criterion, 'taskResponse');
    assert.equal(derived[0]?.examples[0]?.severity, 'minor');
  });

  it('keeps model-provided severity over the TR taxonomy default', () => {
    const errors: GrammarError[] = [
      {
        category: 'Task Response',
        count: 1,
        examples: [
          example('governments should ban everything', 'taskResponse', {
            errorType: 'UNSUPPORTED_CLAIM',
            severity: 'critical',
          }),
        ],
      },
    ];

    const derived = applyErrorCriterionDerivation(errors, 'task2');
    assert.equal(derived[0]?.examples[0]?.severity, 'critical');
    assert.equal(derived[0]?.examples[0]?.criterion, 'taskResponse');
  });

  it('leaves a Task 1 taxonomy code untouched on a Task 2 essay', () => {
    const errors: GrammarError[] = [
      {
        category: 'Task Response',
        count: 1,
        examples: [
          example('the chart shows nothing', 'taskResponse', {
            errorType: 'MISSING_OVERVIEW',
          }),
        ],
      },
    ];

    const derived = applyErrorCriterionDerivation(errors, 'task2');
    assert.equal(derived[0]?.examples[0]?.criterion, 'taskResponse');
    assert.equal(derived[0]?.examples[0]?.severity, undefined);
  });

  it('leaves non-taskResponse free-text errors untouched', () => {
    const errors: GrammarError[] = [
      {
        category: 'Grammar',
        count: 1,
        examples: [example('technology help us', 'grammaticalRange', { errorType: 'SVA' })],
      },
    ];

    const derived = applyErrorCriterionDerivation(errors, 'task2');
    assert.equal(derived[0]?.examples[0]?.criterion, 'grammaticalRange');
    assert.equal(derived[0]?.examples[0]?.severity, undefined);
  });

  it('fills severity for the OTHER_TR escape hatch', () => {
    const errors: GrammarError[] = [
      {
        category: 'Task Response',
        count: 1,
        examples: [example('off-topic digression', 'taskResponse', { errorType: 'OTHER_TR' })],
      },
    ];

    const derived = applyErrorCriterionDerivation(errors, 'task2');
    assert.equal(derived[0]?.examples[0]?.criterion, 'taskResponse');
    assert.equal(derived[0]?.examples[0]?.severity, 'low');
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
