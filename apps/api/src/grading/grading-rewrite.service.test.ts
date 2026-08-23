import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { GradingRewriteService } from './grading-rewrite.service';
import {
  gradingRewriteResponseSchema,
  generatedGradingRewriteResponseSchema,
  type ImprovedEssayCollocation,
} from '@writebuddy/contracts';
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder';
import { createQuestionSourceHash } from './grading-question-source-identity';
import type { QuestionVisualContentResolver } from './question-visual-content-identity';

const SUBMISSION_ID = '6a48fa9e42456b12a68f2630';
const USER_ID = 'user-1';
const UPGRADED_BANDS = {
  taskResponse: 7,
  coherenceCohesion: 7,
  lexicalResource: 8,
  grammaticalRange: 6,
};
const UPGRADED_OVERALL_BAND = 7;
const VISUAL_CONTENT_HASH_V1 = createHash('sha256').update('visual revision one').digest('hex');
const VISUAL_CONTENT_HASH_V2 = createHash('sha256').update('visual revision two').digest('hex');
function paddedSentence(core: string, wordCount: number): string {
  const words = core.split(/\s+/u);
  return `${[...words, ...Array.from({ length: Math.max(0, wordCount - words.length) }, () => 'carefully')].join(' ')}.`;
}

const VALID_REWRITE_PARAGRAPH_CONTENTS = [
  `${paddedSentence('Modern advertising can shape purchasing decisions', 20)} ${paddedSentence('Its influence deserves balanced analysis', 20)}`,
  [
    paddedSentence('Consumers pay attention to persuasive messages', 18),
    paddedSentence('Celebrity endorsements can create trust', 18),
    paddedSentence('Repeated exposure can strengthen brand loyalty', 18),
    paddedSentence('Clear campaigns improve product awareness', 18),
    paddedSentence('These mechanisms gradually change buying habits', 18),
  ].join(' '),
  [
    paddedSentence('Advertising often relies on emotional appeal', 18),
    paddedSentence('Shared messages can reinforce social trends', 18),
    paddedSentence('Media literacy encourages thoughtful consumption', 18),
    paddedSentence('Informed buyers can reassess consumer priorities', 18),
    paddedSentence('This awareness limits impulsive decisions', 18),
  ].join(' '),
  `${paddedSentence('Advertising therefore has substantial influence', 15)} ${paddedSentence('Consumers should respond with informed judgement', 15)}`,
] as const;
const VALID_REWRITE = VALID_REWRITE_PARAGRAPH_CONTENTS.join('\n\n');
const REWRITE_WORD_COUNT = VALID_REWRITE.split(/\s+/u).length;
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
    assert.doesNotMatch(system, /Do NOT add statistics, examples, or claims not present in the original/);
    assert.match(system, /with the SINGLE exception of the one illustrative example/);
    assert.match(system, /realistic student voice/);
  });

  it('does not add the Task 2 body framework to Task 1 rewrite prompts', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task1', type: 'bar chart' },
      null,
    );
    assert.doesNotMatch(system, /Task 2 body structure/);
    assert.match(system, /do NOT invent new data/);
    assert.doesNotMatch(system, /SINGLE exception/);
  });

  it('injects canonical structural rules without turning them into automatic band deductions', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
      null,
    );

    assert.match(system, /250-300 words/i);
    assert.match(system, /4-7 (?:full )?sentences/i);
    assert.match(system, /official IELTS descriptors/i);
    assert.match(system, /do not automatically deduct/i);
  });

  it('aligns the Task 2 rewrite with diagnosed sentence corrections and reasoning chains', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
      null,
      {
        sentenceCorrections: [
          {
            original: 'Technology is good for study.',
            problem: 'TR: logic jump, thiếu effect.',
            criterion: 'taskResponse',
            rewrite: 'Technology supports study because it broadens access to resources, which raises attainment.',
          },
        ],
        logicAnalysis: [
          {
            currentLogic: 'Technology → Good',
            problem: 'thiếu effect',
            recommendedLogic: 'Technology → Broaden access to resources → Raise attainment',
          },
        ],
      },
    );
    assert.match(system, /Alignment with already-diagnosed feedback/);
    assert.match(system, /MUST realize the substance/);
    assert.match(system, /Recommended reasoning chains to follow/);
    assert.match(system, /Technology → Broaden access to resources → Raise attainment/);
    assert.match(system, /Sentence corrections to realize/);
    assert.match(system, /Technology supports study because it broadens access/);
  });

  it('omits the alignment block when the Task 2 rewrite has no diagnosed feedback', () => {
    const { system: emptyArrays } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
      null,
      { sentenceCorrections: [], logicAnalysis: [] },
    );
    const { system: undefinedFields } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task2', type: 'opinion' },
      null,
    );
    assert.doesNotMatch(emptyArrays, /Alignment with already-diagnosed feedback/);
    assert.doesNotMatch(undefinedFields, /Alignment with already-diagnosed feedback/);
  });

  it('never adds the alignment block to a Task 1 rewrite prompt', () => {
    const { system } = buildFullEssayRewritePrompt(
      { content: 'Essay.', question: 'Question?', task: 'task1', type: 'bar chart' },
      null,
      {
        sentenceCorrections: [
          { original: 'x', problem: 'p', criterion: 'taskResponse', rewrite: 'y' },
        ],
        logicAnalysis: [{ currentLogic: 'a', problem: 'b', recommendedLogic: 'c' }],
      },
    );
    assert.doesNotMatch(system, /Alignment with already-diagnosed feedback/);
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
        wordCount: REWRITE_WORD_COUNT,
      }),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.upgradedOverallBand, 7.5);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedOverallBand, 7.5);
    assert.equal(context.gradingUpdates[0]?.update.$set.wordCount, REWRITE_WORD_COUNT);
  });

  it('feeds persisted sentenceCorrections and logicAnalysis from the grading doc into the rewrite prompt', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations(),
        sentenceCorrections: [
          {
            original: 'Technology is good for study.',
            problem: 'TR: logic jump.',
            criterion: 'taskResponse',
            rewrite: 'Technology supports study by broadening access to resources, which lifts attainment.',
          },
        ],
        logicAnalysis: [
          {
            currentLogic: 'Technology → Good',
            problem: 'thiếu effect',
            recommendedLogic: 'Technology → Broaden access → Lift attainment',
          },
        ],
      },
      openAiContent: createRewriteContent({ wordCount: REWRITE_WORD_COUNT }),
    });

    await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    const callPayload = JSON.stringify(context.openAiCalls[0]);
    assert.match(callPayload, /Alignment with already-diagnosed feedback/u);
    assert.match(callPayload, /Technology → Broaden access → Lift attainment/u);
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

    assert.equal(context.openAiCalls.length, 2);
    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(result.upgradedBands, undefined);
    assert.equal(result.upgradedOverallBand, undefined);
    assert.equal(result.wordCount, undefined);
  });

  it('regenerates cached rewrites when a collocation phrase is missing from the improved essay', async () => {
    const staleRewrite = VALID_REWRITE.replace('shape purchasing decisions', 'shape buying choices');
    // Deliberately wrong IPA (not English respelling) so this exercises the REQUIRED_PHONETICS
    // override for "pay attention to" without tripping the fresh-generation strict phonetic schema.
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: staleRewrite,
        improvedEssayCollocations: createCollocations({ payAttentionPhonetic: 'pay ə tɛn ʃən tə it' }),
      },
      openAiContent: createRewriteContent({
        paragraphs: VALID_PARAGRAPHS,
        topicCollocations: createCollocations({ payAttentionPhonetic: 'pay ə tɛn ʃən tə it' }),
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

  it('never starts another provider cycle when the persisted conflict winner is invalid', async () => {
    const context = createServiceContext({
      grading: {},
      openAiContents: [
        // Valid prose with only a misreported wordCount is accepted after local recount,
        // so this path uses a single paid provider call before the CAS conflict.
        createRewriteContent({ wordCount: 1 }),
        createRewriteContent(),
      ],
      updateMatchedCounts: [0],
      gradingAfterConflict: {
        fullEssayRewrite: 'invalid winner',
        improvedEssayCollocations: createCollocations(),
      },
    });

    await assert.rejects(
      () => context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID),
      (error: unknown) => {
        assert.equal((error as { providerStarted?: unknown }).providerStarted, true);
        return true;
      },
    );
    assert.equal(context.openAiCalls.length, 1);
  });

  it('preserves paid-provider state when a persistence conflict has no valid winner', async () => {
    const context = createServiceContext({
      grading: {},
      updateMatchedCounts: [0],
    });

    await assert.rejects(
      () => context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID),
      (error: unknown) => {
        assert.equal((error as { providerStarted?: unknown }).providerStarted, true);
        return true;
      },
    );
    assert.equal(context.openAiCalls.length, 1);
  });

  it('coalesces concurrent same-process rewrite misses into one provider cycle', async () => {
    const context = createServiceContext({ grading: {} });

    const [first, second] = await Promise.all([
      context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID),
      context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID),
    ]);

    assert.deepEqual(first, second);
    assert.equal(context.openAiCalls.length, 1);
  });

  it('uses one structural repair request and passes issue codes to the repair prompt', async () => {
    const shortInvalid = createRewriteContent({
      paragraphs: [
        { role: 'introduction', content: 'Advertising shapes demand. Consumers should stay alert.' },
        { role: 'body1', content: 'It can build brand loyalty quickly.' },
        { role: 'body2', content: 'Emotional appeal still influences buyers.' },
        { role: 'conclusion', content: 'Careful reading remains important overall.' },
      ],
      wordCount: 20,
    });
    const context = createServiceContext({
      grading: {},
      openAiContents: [
        shortInvalid,
        createRewriteContent(),
      ],
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(result.wordCount, REWRITE_WORD_COUNT);
    assert.equal(context.openAiCalls.length, 2);
    assert.match(JSON.stringify(context.openAiCalls[1]), /word_under_min|body_sentence_count/u);
    assert.equal(context.usageLogs.length, 2);
  });

  it('attaches the published visual for standard Task 1 rewrites and stores source identity', async () => {
    const questionId = new ObjectId();
    const question = {
      task: 'task1' as const,
      type: 'line graph',
      prompt: 'Compare the chart.',
      imageUrl: 'https://cms.youpass.vn/assets/chart.png',
    };
    const task1Paragraphs = [
      { role: 'introduction', content: paddedSentence('The chart shows shape purchasing decisions while readers pay attention to category changes', 30) },
      { role: 'overview', content: `${paddedSentence('Brand loyalty recorded the largest share', 15)} ${paddedSentence('Product awareness remained the smallest measure', 15)}` },
      { role: 'body1', content: paddedSentence('Celebrity endorsements buying habits and emotional appeal moved together', 45) },
      { role: 'body2', content: paddedSentence('Social trends thoughtful consumption and consumer priorities changed gradually', 45) },
    ];
    const task1Content = createRewriteContent({
      paragraphs: task1Paragraphs,
      wordCount: task1Paragraphs.map(({ content }) => content).join(' ').split(/\s+/u).length,
    });
    const context = createServiceContext({
      grading: {},
      essayOverrides: {
        task: 'task1',
        type: 'line graph',
        question: 'Compare the chart.',
        questionId: questionId.toString(),
        questionSourceHash: createQuestionSourceHash(question, question.imageUrl, VISUAL_CONTENT_HASH_V1),
      },
      writingQuestion: {
        _id: questionId,
        status: 'published',
        ...question,
      },
      openAiContent: task1Content,
    });

    await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    // The verified-visual path must use the dedicated vision client, never the text client.
    assert.equal(context.visionCalls.length, 1);
    assert.equal(context.textCalls.length, 0);
    assert.match(JSON.stringify(context.visionCalls[0]), /data:image\/png;base64/u);
    assert.equal(context.gradingUpdates[0]?.update.$set.rewriteSourceCompleteness, 'verified_visual');
    assert.equal(typeof context.gradingUpdates[0]?.update.$set.rewriteSourceHash, 'string');
  });

  it('marks a standard Task 1 rewrite unverifiable when the published question revision changed', async () => {
    const questionId = new ObjectId();
    const context = createServiceContext({
      grading: {},
      essayOverrides: {
        task: 'task1',
        type: 'line graph',
        question: 'Original chart prompt.',
        questionId: questionId.toString(),
        questionSourceHash: createQuestionSourceHash({
          task: 'task1',
          type: 'line graph',
          prompt: 'Original chart prompt.',
          imageUrl: 'https://cms.youpass.vn/assets/chart.png',
        }, 'https://cms.youpass.vn/assets/chart.png', VISUAL_CONTENT_HASH_V1),
      },
      writingQuestion: {
        _id: questionId,
        status: 'published',
        task: 'task1',
        type: 'line graph',
        prompt: 'Revised chart prompt.',
        imageUrl: 'https://cms.youpass.vn/assets/chart.png',
      },
      openAiContent: createTask1RewriteContent(),
    });

    await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.textCalls.length, 1);
    assert.equal(context.visionCalls.length, 0);
    assert.doesNotMatch(JSON.stringify(context.textCalls[0]), /image_url/u);
    assert.equal(context.gradingUpdates[0]?.update.$set.rewriteSourceCompleteness, 'unverifiable');
    assert.equal(context.gradingUpdates[0]?.update.$set.rewriteSourceHash, undefined);
  });

  it('marks a Task 1 rewrite unverifiable when the visual changes under the same prompt', async () => {
    const questionId = new ObjectId();
    const prompt = 'Compare the chart.';
    const context = createServiceContext({
      grading: {},
      essayOverrides: {
        task: 'task1',
        type: 'line graph',
        question: prompt,
        questionId: questionId.toString(),
        questionSourceHash: createQuestionSourceHash({
          task: 'task1',
          type: 'line graph',
          prompt,
          imageUrl: 'https://cms.youpass.vn/assets/chart-v1.png',
        }, 'https://cms.youpass.vn/assets/chart-v1.png', VISUAL_CONTENT_HASH_V1),
      },
      writingQuestion: {
        _id: questionId,
        status: 'published',
        task: 'task1',
        type: 'line graph',
        prompt,
        imageUrl: 'https://cms.youpass.vn/assets/chart-v2.png',
      },
      openAiContent: createTask1RewriteContent(),
    });

    await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.textCalls.length, 1);
    assert.equal(context.visionCalls.length, 0);
    assert.doesNotMatch(JSON.stringify(context.textCalls[0]), /image_url/u);
    assert.equal(context.gradingUpdates[0]?.update.$set.rewriteSourceCompleteness, 'unverifiable');
  });

  it('marks a Task 1 rewrite unverifiable when visual bytes change under the same URL', async () => {
    const questionId = new ObjectId();
    const imageUrl = 'https://cms.youpass.vn/assets/chart.png';
    const question = {
      task: 'task1' as const,
      type: 'line graph',
      prompt: 'Compare the chart.',
      imageUrl,
    };
    const context = createServiceContext({
      grading: {},
      essayOverrides: {
        task: 'task1',
        type: question.type,
        question: question.prompt,
        questionId: questionId.toString(),
        questionSourceHash: createQuestionSourceHash(question, imageUrl, VISUAL_CONTENT_HASH_V1),
      },
      visualContentHash: VISUAL_CONTENT_HASH_V2,
      writingQuestion: {
        _id: questionId,
        status: 'published',
        ...question,
      },
      openAiContent: createTask1RewriteContent(),
    });

    await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.textCalls.length, 1);
    assert.equal(context.visionCalls.length, 0);
    assert.doesNotMatch(JSON.stringify(context.textCalls[0]), /image_url/u);
    assert.equal(context.gradingUpdates[0]?.update.$set.rewriteSourceCompleteness, 'unverifiable');
  });

  it('routes fresh text rewrites through official DeepSeek params when LEARNING_CONTENT_BASE_URL points there', async () => {
    const context = createServiceContext({
      grading: {},
      configOverrides: {
        LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com',
        LEARNING_CONTENT_API_KEY: 'sk-deepseek-dedicated',
      },
    });

    await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.textCalls.length, 1);
    assert.equal(context.visionCalls.length, 0);
    const payload = context.textCalls[0] as {
      max_tokens?: number;
      max_completion_tokens?: number;
      thinking?: { type?: string };
      messages: Array<{ role: string; content: unknown }>;
    };
    assert.equal(payload.max_tokens, 12000);
    assert.deepEqual(payload.thinking, { type: 'disabled' });
    assert.equal(payload.max_completion_tokens, undefined);
    assert.equal(typeof payload.messages[1]?.content, 'string');
    assert.doesNotMatch(JSON.stringify(payload), /image_url/u);
    assert.equal((context.usageLogs[0] as { model?: string })?.model, 'deepseek-v4-flash');
  });

  it('refuses to construct the rewrite service when the official DeepSeek host lacks a dedicated key', () => {
    assert.throws(
      () => createServiceContext({
        grading: {},
        configOverrides: { LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com' },
      }),
      /LEARNING_CONTENT_API_KEY is required for api.deepseek.com/u,
    );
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
        wordCount: REWRITE_WORD_COUNT,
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
      openAiContent: createRewriteContent({ upgradedBands, wordCount: REWRITE_WORD_COUNT }),
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.deepEqual(result.upgradedBands, upgradedBands);
    assert.equal(result.upgradedOverallBand, 7);
    assert.equal(result.wordCount, REWRITE_WORD_COUNT);
    assert.deepEqual(context.gradingUpdates[0]?.update.$set.upgradedBands, upgradedBands);
    assert.equal(context.gradingUpdates[0]?.update.$set.upgradedOverallBand, 7);
    assert.equal(context.gradingUpdates[0]?.update.$set.wordCount, REWRITE_WORD_COUNT);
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
  openAiContents,
  openAiError,
  updateMatchedCounts = [],
  gradingAfterConflict,
  essayOverrides = {},
  visualContentHash = VISUAL_CONTENT_HASH_V1,
  writingQuestion,
  configOverrides,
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
    sentenceCorrections?: unknown;
    logicAnalysis?: unknown;
  };
  openAiContent?: unknown;
  openAiContents?: unknown[];
  openAiError?: Error;
  updateMatchedCounts?: number[];
  gradingAfterConflict?: Record<string, unknown>;
  essayOverrides?: Record<string, unknown>;
  visualContentHash?: string;
  writingQuestion?: Record<string, unknown>;
  configOverrides?: Record<string, string | undefined>;
}) {
  const essayId = new ObjectId(SUBMISSION_ID);
  const essay = {
    _id: essayId,
    userId: USER_ID,
    content: 'Original essay content.',
    question: 'Some people say advertisements influence what people buy. Discuss.',
    task: 'task2',
    type: 'discussion',
    ...essayOverrides,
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

      if (name === 'writing_questions') {
        return {
          async findOne() {
            return writingQuestion ?? null;
          },
        };
      }

      throw new Error(`Unexpected collection ${name}`);
    },
  };

  // The rewrite service resolves two runtimes at construction: LEARNING_CONTENT_*
  // for text and OPENAI_* for Task 1 visuals. Keep every key explicit so tests
  // can see (and override) exactly what the service reads.
  const configValues: Record<string, string | undefined> = {
    OPENAI_API_KEY: 'test-key',
    ...configOverrides,
  };
  const configService = {
    get<T>(key: string, defaultValue?: T): T | string | undefined {
      const value = configValues[key];
      return value === undefined ? defaultValue : value;
    },
  };

  const usageLogs: unknown[] = [];
  const service = new GradingRewriteService(
    db as never,
    configService as never,
    { async logUsageAsync(value: unknown) { usageLogs.push(value); } } as never,
  );
  (service as unknown as { resolveQuestionVisualContent: QuestionVisualContentResolver })
    .resolveQuestionVisualContent = async (imageUrl) => ({
      contentHash: visualContentHash,
      dataUrl: `data:image/png;base64,${Buffer.from(visualContentHash).toString('base64')}`,
      url: imageUrl,
    });
  // Separate text and vision client mocks with their own call logs; openAiCalls
  // stays the combined history most legacy assertions count on.
  const openAiCalls: unknown[] = [];
  const textCalls: unknown[] = [];
  const visionCalls: unknown[] = [];
  const makeClientMock = (clientCalls: unknown[]) => ({
    chat: {
      completions: {
        async create(payload: unknown) {
          clientCalls.push(payload);
          openAiCalls.push(payload);
          if (openAiError) throw openAiError;
          const content = openAiContents?.shift() ?? openAiContent;
          return {
            choices: [
              {
                message: {
                  content: JSON.stringify(content),
                },
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
          };
        },
      },
    },
  });
  const textOpenAiMock = makeClientMock(textCalls);
  const visionOpenAiMock = makeClientMock(visionCalls);
  const clients = service as unknown as { openai: typeof textOpenAiMock; visionOpenai: typeof visionOpenAiMock };
  clients.openai = textOpenAiMock;
  clients.visionOpenai = visionOpenAiMock;

  return { service, gradingUpdates, openAiCalls, textCalls, visionCalls, usageLogs };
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

function createTask1RewriteContent(): RewriteContent {
  const paragraphs = [
    { role: 'introduction', content: paddedSentence('The chart shows shape purchasing decisions while readers pay attention to category changes', 30) },
    { role: 'overview', content: `${paddedSentence('Brand loyalty recorded the largest share', 15)} ${paddedSentence('Product awareness remained the smallest measure', 15)}` },
    { role: 'body1', content: paddedSentence('Celebrity endorsements buying habits and emotional appeal moved together', 45) },
    { role: 'body2', content: paddedSentence('Social trends thoughtful consumption and consumer priorities changed gradually', 45) },
  ];
  return {
    paragraphs,
    topicCollocations: createCollocations(),
    upgradedBands: UPGRADED_BANDS,
    wordCount: paragraphs.map(({ content }) => content).join(' ').split(/\s+/u).length,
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
