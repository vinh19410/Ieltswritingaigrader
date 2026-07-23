import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { GradingRewriteService } from './grading-rewrite.service';
import {
  gradingRewriteResponseSchema,
  generatedGradingRewriteResponseSchema,
  type ImprovedEssayCollocation,
} from '@writebuddy/contracts';
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder';

const SUBMISSION_ID = '6a48fa9e42456b12a68f2630';
const USER_ID = 'user-1';
const UPGRADED_BANDS = {
  taskResponse: 7,
  coherenceCohesion: 7,
  lexicalResource: 8,
  grammaticalRange: 6,
};
const UPGRADED_OVERALL_BAND = 7;
const REWRITE_WORD_COUNT = 35;
const VALID_REWRITE_PARAGRAPH_CONTENTS = [
  'Modern advertising can shape purchasing decisions when consumers pay attention to celebrity endorsements.',
  'It also builds brand loyalty and raises product awareness among potential customers.',
  'Campaigns influence buying habits, create emotional appeal, and reinforce social trends.',
  'Thoughtful consumption can ultimately reshape consumer priorities.',
] as const;
const VALID_REWRITE = VALID_REWRITE_PARAGRAPH_CONTENTS.join('\n\n');
const VALID_PARAGRAPHS = [
  { role: 'introduction', content: VALID_REWRITE_PARAGRAPH_CONTENTS[0] },
  { role: 'body1', content: VALID_REWRITE_PARAGRAPH_CONTENTS[1] },
  { role: 'body2', content: VALID_REWRITE_PARAGRAPH_CONTENTS[2] },
  { role: 'conclusion', content: VALID_REWRITE_PARAGRAPH_CONTENTS[3] },
] as const;

describe('grading rewrite response contract', () => {
  it('retains optional upgraded overall band while accepting legacy payloads', () => {
    const withOverall = gradingRewriteResponseSchema.safeParse(createPublicRewriteContent({
      upgradedOverallBand: UPGRADED_OVERALL_BAND,
    }));
    const legacy = gradingRewriteResponseSchema.safeParse({
      fullEssayRewrite: VALID_REWRITE,
      topicCollocations: createCollocations(),
    });

    assert.equal(withOverall.success, true, `Schema validation failed: ${withOverall.error?.message}`);
    assert.equal(
      (withOverall.data as { upgradedOverallBand?: number }).upgradedOverallBand,
      UPGRADED_OVERALL_BAND,
    );
    assert.equal(legacy.success, true, `Legacy schema validation failed: ${legacy.error?.message}`);
  });

  it('accepts legacy half-band cache payloads but rejects them as fresh generation', () => {
    const upgradedBands = {
      taskResponse: 7.5,
      coherenceCohesion: 7,
      lexicalResource: 7.5,
      grammaticalRange: 7,
    };
    const legacyHalfBandPayload = createPublicRewriteContent({ upgradedBands });
    const freshHalfBandPayload = createRewriteContent({ upgradedBands });

    assert.equal(gradingRewriteResponseSchema.safeParse(legacyHalfBandPayload).success, true);
    assert.equal(generatedGradingRewriteResponseSchema.safeParse(freshHalfBandPayload).success, false);
  });

  it('requests integer upgraded bands without half-band instructions', () => {
    const { system, user } = buildFullEssayRewritePrompt({
      content: 'Essay.',
      question: 'Question?',
      task: 'task2',
      type: 'opinion',
    }, {
      taskResponse: 6.5,
      coherenceCohesion: 6,
      lexicalResource: 6.5,
      grammaticalRange: 6,
    });

    assert.match(system, /integer band score \(4–9 only\)/u);
    assert.match(user, /legacy half band, use the next whole band/u);
    assert.doesNotMatch(system, /0\.5 increments/u);
    assert.doesNotMatch(user, /0\.5–1\.0/u);
  });

  // Phase 3 — improved essay Task 2 body framework (controlled expansion + reconciled constraint)
  it('enforces a Task 2 body framework with controlled example expansion', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
      null,
    );
    assert.match(system, /Task 2 body structure/);
    assert.match(system, /Topic sentence stating the paragraph's main point/);
    assert.match(system, /explanation -> concrete example -> effect\/consequence/);
    assert.match(system, /CONTROLLED expansion/);
    assert.match(system, /only if the original lacks an example for an idea/);
    assert.match(system, /ONE plausible illustration/);
    // hypothetical framing (FIX C1)
    assert.match(system, /hypothetical illustration/);
    assert.match(system, /never as a real event that happened/);
    assert.match(system, /Never change the student's position/);
    assert.match(system, /never fabricate statistics/);
  });

  it('reconciles the old absolute "do not add examples" constraint (no internal contradiction)', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
      null,
    );
    // old absolute prohibition must be gone
    assert.doesNotMatch(system, /Do NOT add statistics, examples, or claims not present in the original/);
    // new carve-out permits exactly one illustrative example (FIX C1)
    assert.match(system, /with the SINGLE exception of the one illustrative example/);
    // realistic student voice preserved
    assert.match(system, /realistic student voice/);
  });

  it('does not add the Task 2 body framework to Task 1 rewrite prompts', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task1', type: 'bar chart' },
      null,
    );
    assert.doesNotMatch(system, /Task 2 body structure/);
    // Task 1 still forbids inventing new data
    assert.match(system, /do NOT invent new data/);
    // Task 1 must keep the absolute prohibition — no controlled-expansion carve-out leaks in
    assert.doesNotMatch(system, /SINGLE exception/);
  });
});

describe('GradingRewriteService collocation cache validation', () => {
  it('normalizes cached pay attention to pronunciation without calling OpenAI', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations({ payAttentionPhonetic: 'pay ə-TEN-shən tə it' }),
        upgradedBands: UPGRADED_BANDS,
        upgradedOverallBand: UPGRADED_OVERALL_BAND,
        wordCount: REWRITE_WORD_COUNT,
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 0);
    assert.equal(result.upgradedOverallBand, UPGRADED_OVERALL_BAND);
    assert.deepEqual(result.upgradedBands, UPGRADED_BANDS);
    assert.equal(result.wordCount, REWRITE_WORD_COUNT);
    assert.equal(findCollocation(result.topicCollocations, 'pay attention to')?.phonetic, '/peɪ əˈtɛn.ʃən tuː/');
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(
      findCollocation(context.gradingUpdates[0]?.update.$set.improvedEssayCollocations, 'pay attention to')?.phonetic,
      '/peɪ əˈtɛn.ʃən tuː/',
    );
  });

  it('persists slash repair for arbitrary cached pronunciation values', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations({ shapePurchasingPhonetic: 'shape purchases' }),
        upgradedBands: UPGRADED_BANDS,
        upgradedOverallBand: UPGRADED_OVERALL_BAND,
        wordCount: REWRITE_WORD_COUNT,
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 0);
    assert.equal(findCollocation(result.topicCollocations, 'shape purchasing decisions')?.phonetic, '/shape purchases/');
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(
      findCollocation(context.gradingUpdates[0]?.update.$set.improvedEssayCollocations, 'shape purchasing decisions')?.phonetic,
      '/shape purchases/',
    );
  });

  it('repairs stale cached upgraded overall band without calling OpenAI', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations(),
        upgradedBands: UPGRADED_BANDS,
        upgradedOverallBand: 5.5,
        wordCount: REWRITE_WORD_COUNT,
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 0);
    assert.equal(result.upgradedOverallBand, UPGRADED_OVERALL_BAND);
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedOverallBand, UPGRADED_OVERALL_BAND);
  });

  it('regenerates cached rewrites when score metadata is missing', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations(),
      },
      openAiContent: createRewriteContent({
        upgradedBands: {
          taskResponse: 8,
          coherenceCohesion: 7,
          lexicalResource: 8,
          grammaticalRange: 7,
        },
        wordCount: 36,
      }),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.upgradedOverallBand, 7.5);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedOverallBand, 7.5);
    assert.equal(context.gradingUpdates[0]?.update.$set.wordCount, 36);
  });

  it('serves legacy cached rewrites when metadata backfill generation fails', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations(),
      },
      openAiError: new Error('upstream unavailable'),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(result.upgradedBands, undefined);
    assert.equal(result.upgradedOverallBand, undefined);
    assert.equal(result.wordCount, undefined);
  });

  it('serves legacy cached rewrites when metadata backfill returns legacy payload', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations(),
      },
      openAiContent: {
        fullEssayRewrite: VALID_REWRITE,
        topicCollocations: createCollocations(),
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(result.upgradedBands, undefined);
    assert.equal(result.upgradedOverallBand, undefined);
    assert.equal(result.wordCount, undefined);
  });

  it('regenerates cached rewrites when a collocation phrase is missing from the improved essay', async () => {
    const staleRewrite = VALID_REWRITE.replace('shape purchasing decisions', 'shape buying choices');
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: staleRewrite,
        improvedEssayCollocations: createCollocations({ payAttentionPhonetic: 'pay ə-TEN-shən tə it' }),
      },
      openAiContent: createRewriteContent({
        paragraphs: VALID_PARAGRAPHS,
        topicCollocations: createCollocations({ payAttentionPhonetic: 'pay ə-TEN-shən tə it' }),
      }),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(result.upgradedOverallBand, UPGRADED_OVERALL_BAND);
    assert.equal(findCollocation(result.topicCollocations, 'shape purchasing decisions')?.phrase, 'shape purchasing decisions');
    assert.equal(findCollocation(result.topicCollocations, 'pay attention to')?.phonetic, '/peɪ əˈtɛn.ʃən tuː/');
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(context.gradingUpdates[0]?.update.$set.fullEssayRewrite, VALID_REWRITE);
  });

  it('regenerates a structurally invalid cached rewrite even when metadata is complete', async () => {
    const invalidRewrite = VALID_REWRITE.replace(/\n\n/gu, ' ');
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: invalidRewrite,
        improvedEssayCollocations: createCollocations(),
        upgradedBands: UPGRADED_BANDS,
        upgradedOverallBand: UPGRADED_OVERALL_BAND,
        wordCount: REWRITE_WORD_COUNT,
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(context.gradingUpdates[0]?.update.$set.fullEssayRewrite, VALID_REWRITE);
  });

  it('regenerates cached rewrites with slash-only phonetics', async () => {
    const collocations = createCollocations();
    collocations[0] = collocation('shape purchasing decisions', '//');
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: collocations,
        upgradedBands: UPGRADED_BANDS,
        upgradedOverallBand: UPGRADED_OVERALL_BAND,
        wordCount: REWRITE_WORD_COUNT,
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(findCollocation(result.topicCollocations, 'shape purchasing decisions')?.phonetic, '/shape purchasing decisions/');
  });

  it('does not serve a structurally invalid cache when generation fails', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE.replace(/\n\n/gu, ' '),
        improvedEssayCollocations: createCollocations(),
      },
      openAiError: new Error('upstream unavailable'),
    });

    await assert.rejects(
      () => context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID),
      /Essay rewrite generation failed/u,
    );
  });

  it('returns the persisted winner when a concurrent regeneration wins the update race', async () => {
    const winnerRewrite = `${VALID_REWRITE} Winner.`;
    const context = createServiceContext({
      grading: {},
      updateMatchedCounts: [0],
      gradingAfterConflict: {
        fullEssayRewrite: winnerRewrite,
        improvedEssayCollocations: createCollocations({
          payAttentionPhonetic: 'peɪ əˈtɛn.ʃən tuː',
        }),
        upgradedBands: UPGRADED_BANDS,
        upgradedOverallBand: UPGRADED_OVERALL_BAND,
        wordCount: REWRITE_WORD_COUNT,
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.fullEssayRewrite, winnerRewrite);
  });

  it('replaces an existing non-string rewrite value with an exact CAS filter', async () => {
    const context = createServiceContext({
      grading: { fullEssayRewrite: null },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);
    const updateFilter = context.gradingUpdates[0]?.filter as { fullEssayRewrite?: unknown };

    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(updateFilter.fullEssayRewrite, null);
  });

  it('clamps fresh rewrite bands to the original essay bands', async () => {
    const context = createServiceContext({
      grading: {
        taskResponse: { band: 8 },
        coherenceCohesion: { band: 8 },
        lexicalResource: { band: 8 },
        grammaticalRange: { band: 8 },
      },
      openAiContent: createRewriteContent({
        upgradedBands: {
          taskResponse: 7, // below original 8 → clamp to 8
          coherenceCohesion: 9,
          lexicalResource: 7, // below original 8 → clamp to 8
          grammaticalRange: 8,
        },
        wordCount: 34,
      }),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.deepEqual(result.upgradedBands, {
      taskResponse: 8,
      coherenceCohesion: 9,
      lexicalResource: 8,
      grammaticalRange: 8,
    });
    // overall from clamped bands: (8 + 9 + 8 + 8) / 4 = 8.25 → 8.5
    assert.equal(result.upgradedOverallBand, 8.5);
    assert.deepEqual(context.gradingUpdates[0]?.update.$set.upgradedBands, {
      taskResponse: 8,
      coherenceCohesion: 9,
      lexicalResource: 8,
      grammaticalRange: 8,
    });
  });

  it('replays legacy half-band cache scores without mutating them', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations(),
        upgradedBands: {
          taskResponse: 7, // below original 8 → clamp to 8
          coherenceCohesion: 7,
          lexicalResource: 7.5,
          grammaticalRange: 6.5,
        },
        upgradedOverallBand: 7,
        wordCount: REWRITE_WORD_COUNT,
        taskResponse: { band: 8 },
        coherenceCohesion: { band: 7 },
        lexicalResource: { band: 7.5 },
        grammaticalRange: { band: 6.5 },
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 0);
    assert.deepEqual(result.upgradedBands, {
      taskResponse: 7,
      coherenceCohesion: 7,
      lexicalResource: 7.5,
      grammaticalRange: 6.5,
    });
    assert.equal(result.upgradedOverallBand, 7);
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedBands, undefined);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedOverallBand, undefined);
  });

  it('persists derived upgraded overall band for fresh rewrites', async () => {
    const upgradedBands = {
      taskResponse: 6,
      coherenceCohesion: 7,
      lexicalResource: 8,
      grammaticalRange: 7,
    };
    const context = createServiceContext({
      grading: {},
      openAiContent: createRewriteContent({ upgradedBands, wordCount: 34 }),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.deepEqual(result.upgradedBands, upgradedBands);
    assert.equal(result.upgradedOverallBand, 7);
    assert.equal(result.wordCount, 34);
    assert.deepEqual(context.gradingUpdates[0]?.update.$set.upgradedBands, upgradedBands);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedOverallBand, 7);
    assert.equal(context.gradingUpdates[0]?.update.$set.wordCount, 34);
  });
});

type UpgradedBands = typeof UPGRADED_BANDS;
type RewriteContent = {
  paragraphs: ReadonlyArray<{ role: string; content: string }>;
  topicCollocations: ImprovedEssayCollocation[];
  upgradedBands?: UpgradedBands;
  upgradedOverallBand?: number;
  wordCount?: number;
};

function createServiceContext({
  grading,
  openAiContent = createRewriteContent(),
  openAiError,
  updateMatchedCounts = [],
  gradingAfterConflict,
}: {
  grading: {
    fullEssayRewrite?: unknown;
    improvedEssayCollocations?: ImprovedEssayCollocation[];
    upgradedBands?: UpgradedBands;
    upgradedOverallBand?: number;
    wordCount?: number;
    taskResponse?: { band: number };
    coherenceCohesion?: { band: number };
    lexicalResource?: { band: number };
    grammaticalRange?: { band: number };
  };
  openAiContent?: unknown;
  openAiError?: Error;
  updateMatchedCounts?: number[];
  gradingAfterConflict?: Record<string, unknown>;
}) {
  const essayId = new ObjectId(SUBMISSION_ID);
  const essay = {
    _id: essayId,
    userId: USER_ID,
    content: 'Original essay content.',
    question: 'Some people say advertisements influence what people buy. Discuss.',
    task: 'task2',
    type: 'discussion',
  };
  const gradingDoc = { essayId, ...grading };
  const gradingUpdates: Array<{ filter: unknown; update: { $set: Record<string, unknown> } }> = [];

  const db = {
    collection(name: string) {
      if (name === 'essays') {
        return {
          async findOne(query: { _id?: ObjectId; userId?: string }) {
            return query._id?.equals(essay._id) && query.userId === essay.userId ? essay : null;
          },
        };
      }

      if (name === 'grading_results') {
        return {
          async findOne(query: { essayId?: ObjectId }) {
            return query.essayId?.equals(essayId) ? gradingDoc : null;
          },
          async updateOne(filter: unknown, update: { $set: Record<string, unknown> }) {
            gradingUpdates.push({ filter, update });
            const matchedCount = updateMatchedCounts.shift() ?? 1;
            if (matchedCount > 0) {
              Object.assign(gradingDoc, update.$set);
            } else if (gradingAfterConflict) {
              Object.assign(gradingDoc, gradingAfterConflict);
            }
            return { matchedCount, modifiedCount: matchedCount };
          },
        };
      }

      throw new Error(`Unexpected collection ${name}`);
    },
  };

  const configService = {
    get<T>(key: string, defaultValue?: T): T | string | undefined {
      if (key === 'OPENAI_API_KEY') return 'test-key';
      if (key === 'OPENAI_MODEL') return defaultValue;
      return undefined;
    },
  };

  const service = new GradingRewriteService(db as never, configService as never);
  const openAiCalls: unknown[] = [];
  (service as unknown as { openai: unknown }).openai = {
    chat: {
      completions: {
        async create(payload: unknown) {
          openAiCalls.push(payload);
          if (openAiError) throw openAiError;
          return {
            choices: [
              {
                message: {
                  content: JSON.stringify(openAiContent),
                },
              },
            ],
          };
        },
      },
    },
  };

  return { service, gradingUpdates, openAiCalls };
}

function createRewriteContent(overrides: Partial<RewriteContent> = {}): RewriteContent {
  return {
    paragraphs: VALID_PARAGRAPHS,
    topicCollocations: createCollocations(),
    upgradedBands: UPGRADED_BANDS,
    wordCount: REWRITE_WORD_COUNT,
    ...overrides,
  };
}

function createPublicRewriteContent(overrides: Record<string, unknown> = {}) {
  return {
    fullEssayRewrite: VALID_REWRITE,
    topicCollocations: createCollocations(),
    upgradedBands: UPGRADED_BANDS,
    wordCount: REWRITE_WORD_COUNT,
    ...overrides,
  };
}

function createCollocations({
  payAttentionPhonetic = '/pay attention to/',
  shapePurchasingPhonetic = '/shape purchasing decisions/',
}: {
  payAttentionPhonetic?: string;
  shapePurchasingPhonetic?: string;
} = {}): ImprovedEssayCollocation[] {
  return [
    collocation('shape purchasing decisions', shapePurchasingPhonetic),
    collocation('pay attention to', payAttentionPhonetic),
    collocation('celebrity endorsements'),
    collocation('brand loyalty'),
    collocation('product awareness'),
    collocation('buying habits'),
    collocation('emotional appeal'),
    collocation('social trends'),
    collocation('thoughtful consumption'),
    collocation('consumer priorities'),
  ];
}

function collocation(phrase: string, phonetic = `/${phrase}/`): ImprovedEssayCollocation {
  return {
    phrase,
    phonetic,
    meaningVi: 'nghia ngan',
  };
}

function findCollocation(
  collocations: ImprovedEssayCollocation[] | unknown,
  phrase: string,
): ImprovedEssayCollocation | undefined {
  return Array.isArray(collocations)
    ? collocations.find((collocation): collocation is ImprovedEssayCollocation => {
      return (
        typeof collocation === 'object' &&
        collocation !== null &&
        'phrase' in collocation &&
        (collocation as ImprovedEssayCollocation).phrase === phrase
      );
    })
    : undefined;
}
