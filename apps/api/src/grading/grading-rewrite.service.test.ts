import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { GradingRewriteService } from './grading-rewrite.service';
import type { ImprovedEssayCollocation } from '@writebuddy/contracts';

const SUBMISSION_ID = '6a48fa9e42456b12a68f2630';
const USER_ID = 'user-1';
const VALID_REWRITE = [
  'Modern advertising can shape purchasing decisions when consumers pay attention to celebrity endorsements.',
  'It also builds brand loyalty, raises product awareness, influences buying habits, creates emotional appeal,',
  'reinforces social trends, encourages thoughtful consumption, and reflects consumer priorities.',
].join(' ');

describe('GradingRewriteService collocation cache validation', () => {
  it('normalizes cached pay attention to pronunciation without calling OpenAI', async () => {
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: VALID_REWRITE,
        improvedEssayCollocations: createCollocations({ payAttentionPhonetic: 'pay ə-TEN-shən tə it' }),
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 0);
    assert.equal(findCollocation(result.topicCollocations, 'pay attention to')?.phonetic, 'peɪ əˈtɛn.ʃən tuː');
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(
      findCollocation(context.gradingUpdates[0]?.update.$set.improvedEssayCollocations, 'pay attention to')?.phonetic,
      'peɪ əˈtɛn.ʃən tuː',
    );
  });

  it('regenerates cached rewrites when a collocation phrase is missing from the improved essay', async () => {
    const staleRewrite = VALID_REWRITE.replace('shape purchasing decisions', 'shape buying choices');
    const context = createServiceContext({
      grading: {
        fullEssayRewrite: staleRewrite,
        improvedEssayCollocations: createCollocations({ payAttentionPhonetic: 'pay ə-TEN-shən tə it' }),
      },
      openAiContent: {
        fullEssayRewrite: VALID_REWRITE,
        topicCollocations: createCollocations({ payAttentionPhonetic: 'pay ə-TEN-shən tə it' }),
      },
    });

    const result = await context.service.generateFullEssayRewrite(USER_ID, SUBMISSION_ID);

    assert.equal(context.openAiCalls.length, 1);
    assert.equal(result.fullEssayRewrite, VALID_REWRITE);
    assert.equal(findCollocation(result.topicCollocations, 'shape purchasing decisions')?.phrase, 'shape purchasing decisions');
    assert.equal(findCollocation(result.topicCollocations, 'pay attention to')?.phonetic, 'peɪ əˈtɛn.ʃən tuː');
    assert.equal(context.gradingUpdates.length, 1);
    assert.equal(context.gradingUpdates[0]?.update.$set.fullEssayRewrite, VALID_REWRITE);
  });
});

function createServiceContext({
  grading,
  openAiContent = { fullEssayRewrite: VALID_REWRITE, topicCollocations: createCollocations() },
}: {
  grading: {
    fullEssayRewrite?: string;
    improvedEssayCollocations?: ImprovedEssayCollocation[];
  };
  openAiContent?: { fullEssayRewrite: string; topicCollocations: ImprovedEssayCollocation[] };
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
            Object.assign(gradingDoc, update.$set);
            return { matchedCount: 1, modifiedCount: 1 };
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

function createCollocations({
  payAttentionPhonetic = '/pay attention to/',
}: {
  payAttentionPhonetic?: string;
} = {}): ImprovedEssayCollocation[] {
  return [
    collocation('shape purchasing decisions'),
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
