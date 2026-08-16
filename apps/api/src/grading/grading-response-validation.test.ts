import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { StrengthItem } from '@writebuddy/contracts';
import {
  GradingResponseRejection,
  parseValidatedGradingResponse,
} from './grading-response-validation';

/** `strengths[]` is `StrengthItem | string` in the schema; tests only build object items. */
function asStrengthItem(value: StrengthItem | string | undefined): StrengthItem | undefined {
  return typeof value === 'string' ? undefined : value;
}

const criterion = {
  band: 7,
  description: 'Đủ ý.',
  strengths: ['Có lập trường rõ'],
  weaknesses: ['Cần thêm ví dụ'],
  suggestions: ['Mở rộng đoạn thân bài'],
};

const logicAnalysis = [
  {
    currentLogic: 'Regulation → Protect children → Healthy',
    problem: 'Thiếu explanation.',
    recommendedLogic: 'Regulation → Reduce exposure → Protect development → Healthier behaviour',
    flawType: 'Slippery Slope',
  },
];

const sentenceCorrections = [
  {
    original: 'From my perspective, I partly agree with this opinion.',
    problem: 'TR: thesis quá ngắn, chưa nêu lý do.',
    criterion: 'taskResponse',
    rewrite: 'From my perspective, I partly agree because regulation can reduce online risks.',
  },
];

function buildResponseBody(overrides: Record<string, unknown> = {}) {
  return {
    taskResponse: criterion,
    coherenceCohesion: criterion,
    lexicalResource: criterion,
    grammaticalRange: criterion,
    errors: [],
    // Present by default so the Task 2 default in attemptFor passes the Task 2
    // enforcement that now requires both examiner blocks.
    logicAnalysis,
    sentenceCorrections,
    ...overrides,
  };
}

const cleanLearnerInput = {
  essay: 'From my perspective, I partly agree with this opinion about technology.',
  question: 'To what extent do you agree or disagree?',
};

function attemptFor(
  body: unknown,
  task = 'task2',
  overrides: { isFinalAttempt?: boolean; learnerInput?: { essay: string; question: string } } = {},
) {
  return {
    aiText: typeof body === 'string' ? body : JSON.stringify(body),
    finishReason: 'stop',
    completionTokens: 200,
    task,
    isFinalAttempt: overrides.isFinalAttempt ?? false,
    learnerInput: overrides.learnerInput ?? cleanLearnerInput,
  };
}

describe('parseValidatedGradingResponse', () => {
  it('returns the validated grade for a well-formed response', () => {
    const result = parseValidatedGradingResponse(attemptFor(buildResponseBody()));

    assert.equal(result.data.taskResponse.band, 7);
    assert.deepEqual(result.data.errors, []);
    assert.deepEqual(result.foreignFieldPaths, []);
  });

  it('rejects an empty reply', () => {
    assert.throws(
      () => parseValidatedGradingResponse({ ...attemptFor(buildResponseBody()), aiText: '' }),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /empty grading response/u.test(err.usageError),
    );
  });

  it('rejects a truncated reply so a half-written grade never reaches the student', () => {
    assert.throws(
      () =>
        parseValidatedGradingResponse({
          ...attemptFor(buildResponseBody()),
          finishReason: 'length',
        }),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /finish_reason=length/u.test(err.usageError),
    );
  });

  it('rejects a reply that is not JSON', () => {
    assert.throws(
      () => parseValidatedGradingResponse(attemptFor('not json at all')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /not valid JSON/u.test(err.usageError),
    );
  });

  it('rejects a reply that misses a required criterion', () => {
    const body = buildResponseBody();
    delete (body as Record<string, unknown>).grammaticalRange;

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body)),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /schema invalid/u.test(err.usageError),
    );
  });

  it('drops malformed optional coaching output instead of failing the whole grade', () => {
    const result = parseValidatedGradingResponse(
      attemptFor(buildResponseBody({ strengthsSummary: { unexpected: 'shape' } })),
    );

    assert.equal(result.data.strengthsSummary, undefined);
    assert.equal(result.data.taskResponse.band, 7);
  });

  it('discards model-supplied word counts so only server values survive', () => {
    const result = parseValidatedGradingResponse(
      attemptFor(buildResponseBody({ wordCount: 999, wordCountWarning: 'made up' })),
    );

    assert.equal((result.data as Record<string, unknown>).wordCount, undefined);
    assert.equal((result.data as Record<string, unknown>).wordCountWarning, undefined);
  });

  it('rejects a task 1 grade whose critical error repeats the essay text as its correction', () => {
    const body = buildResponseBody({
      errors: [
        {
          category: 'Subject-verb agreement',
          count: 1,
          examples: [
            {
              text: 'the chart show',
              correction: 'the chart show',
              explanation: 'Chủ ngữ số ít cần động từ số ít.',
              criterion: 'grammaticalRange',
              errorType: 'SVA',
              severity: 'critical',
            },
          ],
        },
      ],
    });

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body, 'task1')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /Rewrite required/u.test(err.usageError),
    );
  });

  it('rejects a task 1 grade whose major error carries no explanation', () => {
    const body = buildResponseBody({
      errors: [
        {
          category: 'Tense',
          count: 1,
          examples: [
            {
              text: 'the figure rise',
              correction: 'the figure rose',
              explanation: '   ',
              criterion: 'grammaticalRange',
              errorType: 'TENSE',
              severity: 'major',
            },
          ],
        },
      ],
    });

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body, 'task1')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /Guidance required/u.test(err.usageError),
    );
  });

  it('rejects a task 1 grade that omits errorType on an error example', () => {
    const body = buildResponseBody({
      errors: [
        {
          category: 'Grammar',
          count: 1,
          examples: [
            {
              text: 'male aged 16-25',
              correction: 'males aged 16-25',
              explanation: 'Cần dạng số nhiều.',
              criterion: 'grammaticalRange',
              severity: 'minor',
            },
          ],
        },
      ],
    });

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body, 'task1')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /errorType required/u.test(err.usageError),
    );
  });

  it('rejects task 1 when errorType maps to critical but model omitted severity and left correction unchanged', () => {
    const body = buildResponseBody({
      errors: [
        {
          category: 'Subject-verb agreement',
          count: 1,
          examples: [
            {
              text: 'the chart show',
              correction: 'the chart show',
              explanation: 'Chủ ngữ số ít cần động từ số ít.',
              criterion: 'taskResponse',
              errorType: 'SVA',
            },
          ],
        },
      ],
    });

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body, 'task1')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /Rewrite required/u.test(err.usageError),
    );
  });

  it('returns taxonomy-filled severity on an accepted task 1 grade', () => {
    const body = buildResponseBody({
      errors: [
        {
          category: 'Spelling',
          count: 1,
          examples: [
            {
              text: 'procent',
              correction: 'percent',
              explanation: 'Sai chính tả.',
              criterion: 'grammaticalRange',
              errorType: 'SPELLING',
            },
          ],
        },
      ],
    });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task1'));
    assert.equal(result.data.errors[0]?.examples[0]?.severity, 'minor');
    assert.equal(result.data.errors[0]?.examples[0]?.criterion, 'lexicalResource');
  });

  it('accepts the same unrewritten non-taskResponse error shape for task 2', () => {
    const body = buildResponseBody({
      errors: [
        {
          category: 'Subject-verb agreement',
          count: 1,
          examples: [
            {
              text: 'the chart show',
              correction: 'the chart show',
              explanation: '',
              criterion: 'grammaticalRange',
              severity: 'critical',
            },
          ],
        },
      ],
    });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

    assert.equal(result.data.errors.length, 1);
  });

  describe('task 2 taskResponse error enforcement', () => {
    const trError = (overrides: Record<string, unknown> = {}) => ({
      category: 'Task Response',
      count: 1,
      examples: [
        {
          text: 'people all love technology',
          correction: 'many people rely on technology daily',
          explanation: 'Khái quát hóa quá mức.',
          criterion: 'taskResponse',
          errorType: 'OVERGENERALIZATION',
          ...overrides,
        },
      ],
    });

    it('accepts a task 2 grade whose taskResponse error carries a valid TR code', () => {
      const result = parseValidatedGradingResponse(attemptFor(buildResponseBody({ errors: [trError()] }), 'task2'));
      assert.equal(result.data.errors[0]?.examples[0]?.errorType, 'OVERGENERALIZATION');
      // Taxonomy fill: severity derived even though the model omitted it.
      assert.equal(result.data.errors[0]?.examples[0]?.severity, 'minor');
    });

    it('rejects a non-final attempt whose taskResponse error omits errorType', () => {
      const body = buildResponseBody({
        errors: [
          {
            category: 'Task Response',
            count: 1,
            examples: [
              {
                text: 'people all love technology',
                correction: 'many people rely on technology daily',
                explanation: 'Khái quát hóa quá mức.',
                criterion: 'taskResponse',
              },
            ],
          },
        ],
      });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2')),
        (err: unknown) =>
          err instanceof GradingResponseRejection && /errorType required/u.test(err.usageError),
      );
    });

    it('rejects a non-final attempt whose taskResponse error carries a non-TR errorType', () => {
      const body = buildResponseBody({ errors: [trError({ errorType: 'SVA' })] });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2')),
        (err: unknown) =>
          err instanceof GradingResponseRejection && /unknown errorType/u.test(err.usageError),
      );
    });

    it('rejects a non-final attempt whose taskResponse error keeps an unknown severity-less code', () => {
      const body = buildResponseBody({ errors: [trError({ errorType: 'NOT_A_TR_CODE' })] });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2')),
        (err: unknown) =>
          err instanceof GradingResponseRejection && /unknown errorType/u.test(err.usageError),
      );
    });

    it('rejects a non-final critical taskResponse error whose correction copies the span', () => {
      const body = buildResponseBody({
        errors: [trError({ errorType: 'PARTIAL_ADDRESS', severity: 'critical', correction: 'people all love technology' })],
      });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2')),
        (err: unknown) =>
          err instanceof GradingResponseRejection && /Rewrite required/u.test(err.usageError),
      );
    });

    it('accepts the OTHER_TR escape hatch', () => {
      const body = buildResponseBody({ errors: [trError({ errorType: 'OTHER_TR', severity: 'low' })] });
      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));
      assert.equal(result.data.errors[0]?.examples[0]?.errorType, 'OTHER_TR');
    });

    it('degrades on the final attempt by stripping the non-conforming taskResponse example', () => {
      const body = buildResponseBody({
        errors: [
          trError({ errorType: undefined, severity: undefined, correction: 'people all love technology', explanation: '' }),
          // One conforming grammar error category must survive the strip.
          {
            category: 'Grammar',
            count: 1,
            examples: [
              {
                text: 'technology help us',
                correction: 'technology helps us',
                explanation: 'Chủ ngữ số ít.',
                criterion: 'grammaticalRange',
              },
            ],
          },
        ],
      });

      const result = parseValidatedGradingResponse(
        attemptFor(body, 'task2', { isFinalAttempt: true }),
      );

      assert.equal(result.data.errors.length, 1);
      assert.equal(result.data.errors[0]?.examples[0]?.criterion, 'grammaticalRange');
      assert.ok(result.taskResponseDegrade, 'degrade metadata must be reported');
      assert.equal(result.taskResponseDegrade?.droppedCount, 1);
      assert.match(result.taskResponseDegrade?.usageError ?? '', /taskResponse error dropped/u);
    });

    it('keeps a conforming taskResponse example while degrading its broken sibling', () => {
      const body = buildResponseBody({
        errors: [
          {
            category: 'Task Response',
            count: 2,
            examples: [
              {
                text: 'people all love technology',
                correction: 'people all love technology',
                explanation: '',
                criterion: 'taskResponse',
                errorType: 'OVERGENERALIZATION',
                severity: 'major',
              },
              {
                text: 'governments ban everything',
                correction: 'governments may restrict some content',
                explanation: 'Thiếu dẫn chứng.',
                criterion: 'taskResponse',
                errorType: 'UNSUPPORTED_CLAIM',
                severity: 'major',
              },
            ],
          },
        ],
      });

      const result = parseValidatedGradingResponse(
        attemptFor(body, 'task2', { isFinalAttempt: true }),
      );

      assert.equal(result.data.errors[0]?.examples.length, 1);
      assert.equal(result.data.errors[0]?.examples[0]?.errorType, 'UNSUPPORTED_CLAIM');
      assert.equal(result.taskResponseDegrade?.droppedCount, 1);
    });

    it('does not degrade on non-final attempts — the retry loop gets the rejection', () => {
      const body = buildResponseBody({ errors: [trError({ errorType: undefined, severity: undefined })] });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2', { isFinalAttempt: false })),
        (err: unknown) => err instanceof GradingResponseRejection,
      );
    });
  });

  it('rejects a task 2 grade that omits the logic-chain analysis', () => {
    const body = buildResponseBody({ logicAnalysis: [] });

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body, 'task2')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /logicAnalysis required/u.test(err.usageError),
    );
  });

  it('rejects a task 2 grade that omits the sentence corrections', () => {
    const body = buildResponseBody();
    delete (body as Record<string, unknown>).sentenceCorrections;

    assert.throws(
      () => parseValidatedGradingResponse(attemptFor(body, 'task2')),
      (err: unknown) =>
        err instanceof GradingResponseRejection && /sentenceCorrections required/u.test(err.usageError),
    );
  });

  it('strips the task 2-only examiner blocks from a task 1 grade', () => {
    const result = parseValidatedGradingResponse(attemptFor(buildResponseBody(), 'task1'));

    assert.equal((result.data as Record<string, unknown>).logicAnalysis, undefined);
    assert.equal((result.data as Record<string, unknown>).sentenceCorrections, undefined);
  });

  it('strips paragraphFeedback from a task 2 grade even when a chatty model emits it', () => {
    const paragraphFeedback = [
      {
        paragraph: 'introduction',
        quote: 'some opening phrase',
        comment: 'Mở bài ổn.',
        rewrite: 'An improved opening.',
      },
    ];
    const body = buildResponseBody({ paragraphFeedback });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

    assert.equal((result.data as Record<string, unknown>).paragraphFeedback, undefined);
  });

  it('keeps paragraphFeedback on a task 1 grade when the model returns it', () => {
    const paragraphFeedback = [
      {
        paragraph: 'overview',
        quote: 'overall, the chart shows',
        comment: 'Overview rõ.',
        rewrite: 'Overall, the chart illustrates',
      },
    ];
    const body = buildResponseBody({ paragraphFeedback });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task1'));

    assert.deepEqual(
      (result.data as Record<string, unknown>).paragraphFeedback,
      paragraphFeedback,
    );
  });

  it('truncates a task 2 sentence-correction table to the top 8 rows', () => {
    const row = sentenceCorrections[0];
    const body = buildResponseBody({
      sentenceCorrections: Array.from({ length: 12 }, () => ({ ...row })),
    });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

    assert.equal(result.data.sentenceCorrections?.length, 8);
  });

  it('preserves the flawType label on a task 2 logic analysis entry', () => {
    const result = parseValidatedGradingResponse(attemptFor(buildResponseBody(), 'task2'));

    assert.equal(result.data.logicAnalysis?.[0]?.flawType, 'Slippery Slope');
  });

  it('accepts a task 2 logic analysis entry that omits the optional flawType', () => {
    const body = buildResponseBody({
      logicAnalysis: [
        {
          currentLogic: 'A → B',
          problem: 'thiếu effect',
          recommendedLogic: 'A → B → C',
        },
      ],
    });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

    assert.equal(result.data.logicAnalysis?.[0]?.flawType, undefined);
  });

  it('drops an off-taxonomy flawType so a model hallucination never reaches the UI badge', () => {
    const body = buildResponseBody({
      logicAnalysis: [
        {
          currentLogic: 'A → B',
          problem: 'thiếu effect',
          recommendedLogic: 'A → B → C',
          flawType: 'Begging the Question',
        },
      ],
    });

    const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

    assert.equal(result.data.logicAnalysis?.[0]?.flawType, undefined);
  });

  describe('task 2 logic analysis anchoring fields', () => {
    const anchoredEntry = {
      currentLogic: 'I partly agree → technology useful → done',
      problem: 'Đề bài hỏi mức độ đồng ý, nhưng lập luận dừng ở nhận xét chung.',
      recommendedLogic: 'I partly agree → technology helps learning → balanced limits → clear position',
      flawType: 'Missing Consequence',
      essayQuote: 'I partly agree with this opinion',
      whatChanged: 'Thêm link "balanced limits" và thay nhận xét chung bằng lợi ích cụ thể.',
      whyClearer: 'Chain mới trả lời trực tiếp câu hỏi mức độ đồng ý của đề bài.',
    };

    it('keeps all three new fields when essayQuote is verbatim from the essay', () => {
      const body = buildResponseBody({ logicAnalysis: [anchoredEntry] });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      assert.equal(result.data.logicAnalysis?.[0]?.essayQuote, anchoredEntry.essayQuote);
      assert.equal(result.data.logicAnalysis?.[0]?.whatChanged, anchoredEntry.whatChanged);
      assert.equal(result.data.logicAnalysis?.[0]?.whyClearer, anchoredEntry.whyClearer);
    });

    it('keeps essayQuote when casing and whitespace differ from the essay', () => {
      const entry = {
        ...anchoredEntry,
        essayQuote: 'i   PARTLY agree with this opinion',
      };
      const body = buildResponseBody({ logicAnalysis: [entry] });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      // Exact string may be whitespace-normalized by the script sanitizer; the
      // contract under test is that the quote survives, not that it is dropped.
      assert.ok(result.data.logicAnalysis?.[0]?.essayQuote);
    });

    it('keeps an ellipsis-truncated essayQuote whose remainder still matches the essay', () => {
      const entry = {
        ...anchoredEntry,
        essayQuote: 'From my perspective, I partly agree…',
      };
      const body = buildResponseBody({ logicAnalysis: [entry] });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      assert.equal(result.data.logicAnalysis?.[0]?.essayQuote, entry.essayQuote);
    });

    it('drops a paraphrased essayQuote so a fake "from your essay" quote never reaches the learner', () => {
      const entry = {
        ...anchoredEntry,
        essayQuote: 'individuals are unable to adjust their personal habits',
      };
      const body = buildResponseBody({ logicAnalysis: [entry] });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      assert.equal(result.data.logicAnalysis?.[0]?.essayQuote, undefined);
      assert.equal(result.data.logicAnalysis?.[0]?.whatChanged, entry.whatChanged);
    });

    it('normalizes empty-string new fields to undefined instead of rejecting the grade', () => {
      const entry = {
        ...anchoredEntry,
        essayQuote: '',
        whatChanged: '   ',
        whyClearer: '',
      };
      const body = buildResponseBody({ logicAnalysis: [entry] });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      assert.equal(result.data.logicAnalysis?.[0]?.essayQuote, undefined);
      assert.equal(result.data.logicAnalysis?.[0]?.whatChanged, undefined);
      assert.equal(result.data.logicAnalysis?.[0]?.whyClearer, undefined);
      assert.equal(result.data.taskResponse.band, 7);
    });

    it('drops a degenerate one-letter essayQuote that anchors nothing', () => {
      const entry = {
        ...anchoredEntry,
        essayQuote: 'a',
      };
      const body = buildResponseBody({ logicAnalysis: [entry] });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      assert.equal(result.data.logicAnalysis?.[0]?.essayQuote, undefined);
    });

    it('accepts a legacy four-field entry with all new fields undefined', () => {
      const body = buildResponseBody({
        logicAnalysis: [
          {
            currentLogic: 'A → B',
            problem: 'thiếu effect',
            recommendedLogic: 'A → B → C',
          },
        ],
      });

      const result = parseValidatedGradingResponse(attemptFor(body, 'task2'));

      assert.equal(result.data.logicAnalysis?.[0]?.essayQuote, undefined);
      assert.equal(result.data.logicAnalysis?.[0]?.whatChanged, undefined);
      assert.equal(result.data.logicAnalysis?.[0]?.whyClearer, undefined);
    });
  });

  it('keeps the client-facing message free of model diagnostics', () => {
    try {
      parseValidatedGradingResponse(attemptFor('not json at all'));
      assert.fail('expected a rejection');
    } catch (err) {
      assert(err instanceof GradingResponseRejection);
      assert(err.logDetail.includes('completionTokens=200'));
      assert(!err.usageError.includes('completionTokens'));
    }
  });

  describe('non-Latin script leak policy', () => {
    it('rejects a non-final attempt whose upgradeHint leaks a Hebrew glyph', () => {
      const body = buildResponseBody({
        taskResponse: {
          ...criterion,
          strengths: [
            { text: 'Có lập trường rõ', canUpgradeFurther: true, upgradeHint: '...của một bên בלבד.' },
          ],
        },
      });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2', { isFinalAttempt: false })),
        (err: unknown) =>
          err instanceof GradingResponseRejection &&
          /^AI grading response contained non-Latin script text\./u.test(err.usageError),
      );
    });

    it('strips the same leak on the final attempt and returns the sanitized grade', () => {
      const body = buildResponseBody({
        taskResponse: {
          ...criterion,
          strengths: [
            { text: 'Có lập trường rõ', canUpgradeFurther: true, upgradeHint: '...của một bên בלבד.' },
          ],
        },
      });

      const result = parseValidatedGradingResponse(
        attemptFor(body, 'task2', { isFinalAttempt: true }),
      );

      assert.deepEqual(result.foreignFieldPaths, ['taskResponse.strengths[0].upgradeHint']);
      assert.equal(asStrengthItem(result.data.taskResponse.strengths[0])?.upgradeHint, '...của một bên.');
    });

    it('does not reject a clean non-final attempt', () => {
      const result = parseValidatedGradingResponse(
        attemptFor(buildResponseBody(), 'task2', { isFinalAttempt: false }),
      );

      assert.deepEqual(result.foreignFieldPaths, []);
    });

    it('passes through a glyph that also appears in the learner essay (essay-origin guard)', () => {
      const body = buildResponseBody({
        coherenceCohesion: {
          ...criterion,
          weaknesses: ['Học sinh trích dẫn "בלבד" nhưng chưa giải thích.'],
        },
      });

      const result = parseValidatedGradingResponse(
        attemptFor(body, 'task2', {
          isFinalAttempt: false,
          learnerInput: {
            essay: 'The student quoted "בלבד" without explaining it.',
            question: cleanLearnerInput.question,
          },
        }),
      );

      assert.deepEqual(result.foreignFieldPaths, []);
    });

    it('does not reject a non-final attempt whose only difference is whitespace cleanup', () => {
      const body = buildResponseBody({
        taskResponse: {
          ...criterion,
          description: '  Đủ ý .',
          weaknesses: ['Cần thêm ví dụ  hơn'],
        },
      });

      const result = parseValidatedGradingResponse(
        attemptFor(body, 'task2', { isFinalAttempt: false }),
      );

      assert.deepEqual(result.foreignFieldPaths, []);
    });

    it('rejects a non-final attempt whose upgradeHint leaks a Cf format-control glyph (RLO)', () => {
      const body = buildResponseBody({
        taskResponse: {
          ...criterion,
          strengths: [
            { text: 'Có lập trường rõ', canUpgradeFurther: true, upgradeHint: '...của một bên ‮flip.' },
          ],
        },
      });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2', { isFinalAttempt: false })),
        (err: unknown) =>
          err instanceof GradingResponseRejection &&
          /^AI grading response contained non-Latin script text\./u.test(err.usageError),
      );
    });

    it('rejects a final attempt whose strip would empty a required .min(1) field', () => {
      const body = buildResponseBody({
        logicAnalysis: [
          {
            currentLogic: 'Regulation → Protect children → Healthy',
            problem: 'בלבד',
            recommendedLogic: 'Regulation → Reduce exposure → Protect development → Healthier behaviour',
          },
        ],
      });

      assert.throws(
        () => parseValidatedGradingResponse(attemptFor(body, 'task2', { isFinalAttempt: true })),
        (err: unknown) =>
          err instanceof GradingResponseRejection &&
          /left required fields empty/u.test(err.usageError),
      );
    });
  });
});
