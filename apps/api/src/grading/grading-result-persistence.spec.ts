import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import OpenAI from 'openai';
import type { GradingRequest } from '@writebuddy/contracts';
import { alignGrammarErrorsToEssay } from '@writebuddy/contracts';
import { GradingService } from './grading.service';
import { SubmissionsService } from '../submissions/submissions.service';
import {
  GRADING_MAX_COMPLETION_TOKENS,
  GRADING_OPENAI_MAX_ATTEMPTS,
  GRADING_OPENAI_MAX_RETRIES,
  GRADING_OPENAI_TIMEOUT_MS,
} from './grading-openai-runtime';
import { createQuestionSourceHash } from './grading-question-source-identity';
import type { QuestionVisualContentResolver } from './question-visual-content-identity';

const essayRequest: GradingRequest = {
  essay: {
    content: 'Technology helps people communicate faster and work more efficiently.',
    question: 'Some people think technology has made life better. To what extent do you agree?',
    task: 'task2',
    type: 'opinion',
  },
};

const aiGradingResponse = {
  overallBand: 7,
  taskResponse: {
    band: 7,
    description: 'Bài viết trả lời đúng trọng tâm.',
    strengths: ['Có lập trường rõ với "technology helps people communicate faster"'],
    weaknesses: ['Phát triển ý "work more efficiently" còn ngắn'],
    suggestions: ['Mở rộng ví dụ cụ thể hơn'],
    subCriteria: {
      relevanceToPrompt: 8,
      positionClarity: 7,
      ideaDevelopment: 6,
    },
  },
  coherenceCohesion: {
    band: 7,
    description: 'Mạch bài rõ.',
    strengths: ['Có trình tự hợp lý'],
    weaknesses: ['Cần thêm liên kết'],
    suggestions: ['Dùng từ nối chính xác hơn'],
  },
  lexicalResource: {
    band: 7,
    description: 'Từ vựng phù hợp.',
    strengths: ['Từ vựng đúng chủ đề'],
    weaknesses: ['Một vài cụm còn lặp'],
    suggestions: ['Thay thế bằng collocation tự nhiên hơn'],
  },
  grammaticalRange: {
    band: 7,
    description: 'Ngữ pháp tương đối tốt.',
    strengths: ['Có câu phức'],
    weaknesses: ['Một số lỗi nhỏ'],
    suggestions: ['Rà soát chủ vị'],
  },
  errors: [],
  paragraphFeedback: [
    {
      paragraph: 'introduction',
      quote: 'Technology helps people communicate faster',
      comment: 'Câu mở đầu đúng hướng nhưng cần nêu lập trường rõ hơn.',
      rewrite: 'Technology has made life easier by helping people communicate faster and work more efficiently.',
    },
  ],
  logicAnalysis: [
    {
      currentLogic: 'Technology → Faster communication → Better life',
      problem: 'Thiếu explanation về vì sao giao tiếp nhanh cải thiện chất lượng sống.',
      recommendedLogic: 'Technology → Faster communication → Stronger relationships → Better life',
    },
  ],
  sentenceCorrections: [
    {
      original: 'Technology helps people communicate faster and work more efficiently.',
      problem: 'TR: ý còn chung, chưa chứng minh. LR: diễn đạt đơn giản.',
      criterion: 'taskResponse',
      rewrite: 'Modern technology enables people to communicate almost instantly and to complete tasks far more efficiently.',
    },
  ],
};

describe('grading result persistence', () => {
  it('configures OpenAI grading requests for the synchronous gateway budget', () => {
    const service = new GradingService(
      createMemoryDb(new ObjectId()) as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    const openai = (service as unknown as { openai: { maxRetries: number; timeout: number } }).openai;

    assert.equal(openai.timeout, GRADING_OPENAI_TIMEOUT_MS);
    assert.equal(openai.maxRetries, GRADING_OPENAI_MAX_RETRIES);
  });

  it('sends GRADING_MAX_COMPLETION_TOKENS on grading completion requests', async () => {
    const requests: Array<Record<string, unknown>> = [];
    const service = new GradingService(
      createMemoryDb(new ObjectId()) as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    Reflect.set(service, 'openai', createOpenAiClient(aiGradingResponse, requests));

    await service.gradeEssay(essayRequest, 'user-1');

    assert.equal(requests[0]?.max_completion_tokens, GRADING_MAX_COMPLETION_TOKENS);
    assert.equal(requests[0]?.max_completion_tokens, 12000);
  });

  it('does not retry a timed-out grading request past the gateway budget', async () => {
    const db = createMemoryDb(new ObjectId());
    const usageLogger = createUsageLogger();
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      usageLogger as never,
      createEventEmitter() as never,
    );
    const openai = createTimedOutOpenAiClient();
    (service as unknown as { openai: unknown }).openai = openai;

    await assert.rejects(() => service.gradeEssay(essayRequest, 'user-1'), /Essay grading failed/u);

    assert.equal(openai.calls, GRADING_OPENAI_MAX_ATTEMPTS);
    assert.equal(db.gradingResults.length, 0);
    assert.equal(usageLogger.calls.length, 1);
    assert.equal(usageLogger.calls[0]?.success, false);
  });

  it('persists enriched grading fields and replays them in submission detail', async () => {
    const essayId = new ObjectId();
    const db = createMemoryDb(essayId);
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient({
      ...aiGradingResponse,
      overallBand: 4,
    });

    const result = await service.gradeEssay(essayRequest, 'user-1');

    assert.deepEqual(result.taskResponse.subCriteria, aiGradingResponse.taskResponse.subCriteria);
    // Task 2 paragraphFeedback is stripped on the write path — the model may still
    // emit it (chatty), but it must not survive into the returned or persisted grade.
    assert.equal(result.paragraphFeedback, undefined);
    assert.equal(result.overallBand, 7);
    const persisted = db.gradingResults[0] as {
      overallBand: number;
      taskResponse: typeof aiGradingResponse.taskResponse;
      paragraphFeedback: typeof aiGradingResponse.paragraphFeedback;
    };

    assert.deepEqual(persisted.taskResponse.subCriteria, aiGradingResponse.taskResponse.subCriteria);
    assert.equal(persisted.paragraphFeedback, undefined);
    assert.equal(persisted.overallBand, 7);

    const detail = await new SubmissionsService(db as never).findOne('user-1', essayId.toHexString());

    assert.deepEqual(detail.gradingResult?.taskResponse.subCriteria, aiGradingResponse.taskResponse.subCriteria);
    assert.equal(detail.gradingResult?.paragraphFeedback, undefined);
  });

  it('snapshots the published Task 1 visual identity with the essay submission', async () => {
    const essayId = new ObjectId();
    const questionId = new ObjectId();
    const writingQuestion = {
      _id: questionId,
      status: 'published',
      task: 'task1' as const,
      type: 'line graph',
      prompt: 'Compare the chart.',
      imageUrl: 'https://cms.youpass.vn/assets/chart-v1.png',
    };
    const db = createMemoryDb(essayId, writingQuestion);
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient(aiGradingResponse);
    const imageContentHash = createHash('sha256').update('chart revision one').digest('hex');
    (service as unknown as { resolveQuestionVisualContent: QuestionVisualContentResolver })
      .resolveQuestionVisualContent = async () => ({
        contentHash: imageContentHash,
        dataUrl: 'data:image/png;base64,Y2hhcnQgcmV2aXNpb24gb25l',
        url: writingQuestion.imageUrl,
      });

    await service.gradeEssay({
      essay: {
        content: 'The chart compares visitor numbers for two museums over time.',
        question: writingQuestion.prompt,
        task: 'task1',
        type: 'line graph',
        questionId: questionId.toHexString(),
      },
    }, 'user-1');

    assert.equal(
      db.essays[0]?.questionSourceHash,
      createQuestionSourceHash(writingQuestion, writingQuestion.imageUrl, imageContentHash),
    );
  });

  it('replays legacy half-band rewrite criteria without ceiling them', async () => {
    const essayId = new ObjectId();
    const db = createMemoryDb(essayId);
    db.essays.push({
      _id: essayId,
      userId: 'user-1',
      content: 'Original essay content.',
      question: essayRequest.essay.question,
      task: essayRequest.essay.task,
      type: essayRequest.essay.type,
      wordCount: 8,
      submittedAt: new Date('2026-07-08T00:00:00.000Z'),
    });
    db.gradingResults.push({
      essayId,
      ...aiGradingResponse,
      taskResponse: { ...aiGradingResponse.taskResponse, band: 7.5 },
      fullEssayRewrite: VALID_REWRITE_FOR_REPLAY,
      improvedEssayCollocations: createReplayCollocations(),
      upgradedBands: {
        taskResponse: 7.5,
        coherenceCohesion: 7,
        lexicalResource: 8,
        grammaticalRange: 7,
      },
      upgradedOverallBand: 5.5,
      wordCount: 35,
    });

    const detail = await new SubmissionsService(db as never).findOne('user-1', essayId.toHexString());

    assert.deepEqual(detail.gradingResult?.upgradedBands, {
      taskResponse: 7.5,
      coherenceCohesion: 7,
      lexicalResource: 8,
      grammaticalRange: 7,
    });
    assert.equal(detail.gradingResult?.upgradedOverallBand, 7.5);
    assert.equal(detail.gradingResult?.wordCount, 35);
  });

  it('persists grading errors after quote alignment and duplicate span cleanup', async () => {
    const essayId = new ObjectId();
    const db = createMemoryDb(essayId);
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient({
      ...aiGradingResponse,
      errors: [
        {
          category: 'Grammar',
          count: 1,
          examples: [
            {
              text: 'Technology helps people',
              correction: 'Technology helps people communicate faster and work more efficiently.',
              explanation: 'Complete sentence correction.',
              criterion: 'grammaticalRange',
            },
          ],
        },
        {
          category: 'Lexical Resource',
          count: 1,
          examples: [
            {
              text: 'technology helps people',
              correction: 'Technology enables people to communicate faster and work more efficiently.',
              explanation: 'Duplicate aligned quote should be removed.',
              criterion: 'lexicalResource',
            },
          ],
        },
      ],
    });

    const result = await service.gradeEssay(essayRequest, 'user-1');
    const persisted = db.gradingResults[0] as { errors: typeof result.errors };

    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0]?.count, 1);
    assert.equal(result.errors[0]?.examples[0]?.text, 'Technology helps people');
    assert.equal(result.errors[0]?.examples[0]?.criterion, 'grammaticalRange');
    assert.deepEqual(persisted.errors, result.errors);
  });
});

const TASK1_ESSAY_CONTENT =
  'The chart show that sales rose sharply in 2020. The figure rise again after a short decline.';

const task1Request: GradingRequest = {
  essay: {
    content: TASK1_ESSAY_CONTENT,
    question: 'The chart below shows sales figures. Summarise the information.',
    task: 'task1',
    type: 'bar chart',
  },
};

/**
 * Build a model reply at a chosen band. The model may only report whole-number
 * criterion bands, so a half-band overall has to come from mixed criteria — pass a
 * four-value tuple in criterion order for those cases.
 */
function bandedResponse(
  bands: number | [number, number, number, number],
  errors: unknown[] = [],
) {
  const [taskResponse, coherenceCohesion, lexicalResource, grammaticalRange] =
    typeof bands === 'number' ? [bands, bands, bands, bands] : bands;
  const criterion = (value: number) => ({ ...aiGradingResponse.taskResponse, band: value });
  return {
    taskResponse: criterion(taskResponse),
    coherenceCohesion: criterion(coherenceCohesion),
    lexicalResource: criterion(lexicalResource),
    grammaticalRange: criterion(grammaticalRange),
    errors,
  };
}

describe('grading response recovery inside the attempt loop', () => {
  it('spends a second model call when the first reply is off-schema, then grades', async () => {
    const db = createMemoryDb(new ObjectId());
    const usageLogger = createUsageLogger();
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      usageLogger as never,
      createEventEmitter() as never,
    );
    const openai = createSequencedOpenAiClient([{ taskResponse: { band: 7 } }, aiGradingResponse]);
    (service as unknown as { openai: unknown }).openai = openai;

    const result = await service.gradeEssay(essayRequest, 'user-1');

    assert.equal(openai.calls, 2);
    assert.equal(result.overallBand, 7);
    assert.equal(db.gradingResults.length, 1);
    assert.equal(usageLogger.calls.at(-1)?.success, true);
  });

  it('gives up after the attempt budget when every reply is off-schema', async () => {
    const db = createMemoryDb(new ObjectId());
    const usageLogger = createUsageLogger();
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      usageLogger as never,
      createEventEmitter() as never,
    );
    const openai = createSequencedOpenAiClient([{ taskResponse: { band: 7 } }]);
    (service as unknown as { openai: unknown }).openai = openai;

    await assert.rejects(() => service.gradeEssay(essayRequest, 'user-1'), /Essay grading failed/u);

    assert.equal(openai.calls, GRADING_OPENAI_MAX_ATTEMPTS);
    assert.equal(db.gradingResults.length, 0);
    assert.equal(usageLogger.calls.length, 1);
    assert.equal(usageLogger.calls[0]?.success, false);
  });

  it('retries a task 1 reply whose critical error arrives without a rewrite', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    const unrewritten = bandedResponse(7, [
      {
        category: 'Subject-verb agreement',
        count: 1,
        examples: [
          {
            text: 'The chart show',
            correction: 'The chart show',
            explanation: 'Chủ ngữ số ít cần động từ số ít.',
            criterion: 'grammaticalRange',
            severity: 'critical',
            errorType: 'SVA',
          },
        ],
      },
    ]);
    const rewritten = bandedResponse(7, [
      {
        category: 'Subject-verb agreement',
        count: 1,
        examples: [
          {
            text: 'The chart show',
            correction: 'The chart shows',
            explanation: 'Chủ ngữ số ít cần động từ số ít.',
            criterion: 'grammaticalRange',
            severity: 'critical',
            errorType: 'SVA',
          },
        ],
      },
    ]);
    const openai = createSequencedOpenAiClient([unrewritten, rewritten]);
    (service as unknown as { openai: unknown }).openai = openai;

    const result = await service.gradeEssay(task1Request, 'user-1');

    assert.equal(openai.calls, 2);
    assert.equal(result.errors[0]?.examples[0]?.correction, 'The chart shows');
  });

  it('accepts a task 2 reply that task 1 enforcement would have rejected', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    const openai = createSequencedOpenAiClient([
      {
        ...aiGradingResponse,
        errors: [
          {
            category: 'Word choice',
            count: 1,
            examples: [
              {
                text: 'communicate faster',
                correction: 'communicate faster',
                explanation: '',
                criterion: 'lexicalResource',
                severity: 'critical',
              },
            ],
          },
        ],
      },
    ]);
    (service as unknown as { openai: unknown }).openai = openai;

    const result = await service.gradeEssay(essayRequest, 'user-1');

    assert.equal(openai.calls, 1);
    assert.equal(result.errors.length, 1);
  });
});

describe('severity-aware error shaping', () => {
  it('shows polish-level errors to a student below band 6.5 (no band filtering)', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient(
      bandedResponse(6, [
        {
          category: 'Mixed severity',
          count: 2,
          examples: [
            {
              text: 'The chart show',
              correction: 'The chart shows',
              explanation: 'Sai chủ-động từ.',
              criterion: 'grammaticalRange',
              severity: 'critical',
              errorType: 'SVA',
            },
            {
              text: 'in 2020',
              correction: 'during 2020',
              explanation: 'Giới từ tự nhiên hơn.',
              criterion: 'grammaticalRange',
              severity: 'minor',
              errorType: 'PREPOSITION',
            },
          ],
        },
      ]),
    );

    const result = await service.gradeEssay(task1Request, 'user-1');

    assert.equal(result.overallBand, 6);
    assert.equal(result.errors.length, 1);
    // Band <= 6.0 now keeps every severity, including the minor polish-level note.
    assert.equal(result.errors[0]?.count, 2);
    assert.deepEqual(
      result.errors[0]?.examples.map((example) => example.severity),
      ['critical', 'minor'],
    );
  });

  it('shows every severity level once the student reaches band 6.5', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient(
      bandedResponse([7, 7, 6, 6], [
        {
          category: 'Mixed severity',
          count: 2,
          examples: [
            {
              text: 'The chart show',
              correction: 'The chart shows',
              explanation: 'Sai chủ-động từ.',
              criterion: 'grammaticalRange',
              severity: 'critical',
              errorType: 'SVA',
            },
            {
              text: 'in 2020',
              correction: 'during 2020',
              explanation: 'Giới từ tự nhiên hơn.',
              criterion: 'grammaticalRange',
              severity: 'minor',
              errorType: 'PREPOSITION',
            },
          ],
        },
      ]),
    );

    const result = await service.gradeEssay(task1Request, 'user-1');

    assert.equal(result.overallBand, 6.5);
    assert.equal(result.errors[0]?.count, 2);
  });

  it('re-derives the task 1 criterion from the reported error type', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient(
      bandedResponse(7, [
        {
          category: 'Spelling',
          count: 1,
          examples: [
            {
              text: 'The chart show',
              correction: 'The chart shows',
              explanation: 'Sai chính tả.',
              criterion: 'taskResponse',
              severity: 'minor',
              errorType: 'SPELLING',
            },
          ],
        },
      ]),
    );

    const result = await service.gradeEssay(task1Request, 'user-1');

    assert.equal(result.errors[0]?.examples[0]?.criterion, 'lexicalResource');
  });

  it('keeps the model criterion for task 2 free-text errors the TR taxonomy does not cover', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient({
      ...aiGradingResponse,
      errors: [
        {
          category: 'Spelling',
          count: 1,
          examples: [
            {
              text: 'communicate faster',
              correction: 'communicate more quickly',
              explanation: 'Diễn đạt rõ hơn.',
              criterion: 'lexicalResource',
              errorType: 'SPELLING',
            },
          ],
        },
      ],
    });

    const result = await service.gradeEssay(essayRequest, 'user-1');

    assert.equal(result.errors[0]?.examples[0]?.criterion, 'lexicalResource');
  });

  it('degrades a task 2 taskResponse error carrying a non-TR error type on the final attempt', async () => {
    const db = createMemoryDb(new ObjectId());
    const service = new GradingService(
      db as never,
      createConfigService() as never,
      createUsageLogger() as never,
      createEventEmitter() as never,
    );
    (service as unknown as { openai: unknown }).openai = createOpenAiClient({
      ...aiGradingResponse,
      errors: [
        {
          category: 'Spelling',
          count: 1,
          examples: [
            {
              text: 'communicate faster',
              correction: 'communicate more quickly',
              explanation: 'Diễn đạt rõ hơn.',
              criterion: 'taskResponse',
              errorType: 'SPELLING',
            },
          ],
        },
      ],
    });

    const result = await service.gradeEssay(essayRequest, 'user-1');

    // The non-conforming taskResponse example is stripped on the final attempt
    // instead of failing the submission; the grade still ships.
    assert.equal(result.errors.length, 0);
  });
});

function createMemoryDb(essayId: ObjectId, writingQuestion?: Record<string, unknown>) {
  const state = {
    essays: [] as Array<Record<string, unknown>>,
    gradingResults: [] as Array<Record<string, unknown>>,
    collection(name: string) {
      if (name === 'essays') {
        return {
          insertOne: async (doc: Record<string, unknown>) => {
            state.essays.push({ ...doc, _id: essayId });
            return { insertedId: essayId };
          },
          findOne: async (filter: { _id?: ObjectId; userId?: string }) =>
            state.essays.find((doc) =>
              doc._id instanceof ObjectId &&
              filter._id instanceof ObjectId &&
              doc._id.equals(filter._id) &&
              doc.userId === filter.userId
            ) ?? null,
          updateOne: async (
            filter: { _id?: ObjectId; userId?: string },
            update: { $set: Record<string, unknown> },
          ) => {
            const essay = state.essays.find((doc) =>
              doc._id instanceof ObjectId &&
              filter._id instanceof ObjectId &&
              doc._id.equals(filter._id) &&
              doc.userId === filter.userId
            );
            if (!essay) return { matchedCount: 0, modifiedCount: 0 };
            Object.assign(essay, update.$set);
            return { matchedCount: 1, modifiedCount: 1 };
          },
        };
      }

      if (name === 'grading_results') {
        return {
          insertOne: async (doc: Record<string, unknown>) => {
            state.gradingResults.push(doc);
            return { insertedId: new ObjectId() };
          },
          findOne: async (filter: { essayId?: ObjectId }) =>
            state.gradingResults.find((doc) =>
              doc.essayId instanceof ObjectId &&
              filter.essayId instanceof ObjectId &&
              doc.essayId.equals(filter.essayId)
            ) ?? null,
        };
      }

      if (name === 'writing_questions') {
        return {
          findOne: async (filter: { _id?: ObjectId; status?: string }) =>
            writingQuestion &&
            writingQuestion._id instanceof ObjectId &&
            filter._id instanceof ObjectId &&
            writingQuestion._id.equals(filter._id) &&
            writingQuestion.status === filter.status
              ? writingQuestion
              : null,
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  };

  return state;
}

function createConfigService() {
  return {
    get(key: string, defaultValue?: string) {
      if (key === 'OPENAI_API_KEY') return 'test-key';
      return defaultValue;
    },
  };
}

function createUsageLogger() {
  const calls: Array<{ success: boolean }> = [];

  return {
    calls,
    logUsage(entry: { success: boolean }) {
      calls.push(entry);
    },
  };
}

function createEventEmitter() {
  return {
    emit() {
      return true;
    },
  };
}

function createOpenAiClient(
  responseBody: unknown,
  requests: Array<Record<string, unknown>> = [],
) {
  return {
    chat: {
      completions: {
        create: async (request: Record<string, unknown>) => {
          requests.push(request);
          return {
            choices: [
              {
                finish_reason: 'stop',
                message: { content: JSON.stringify(responseBody) },
              },
            ],
            usage: {
              prompt_tokens: 100,
              completion_tokens: 200,
              total_tokens: 300,
            },
          };
        },
      },
    },
  };
}

const VALID_REWRITE_FOR_REPLAY = [
  'Modern advertising can shape purchasing decisions when consumers pay attention to celebrity endorsements.',
  'It also builds brand loyalty and raises product awareness among potential customers.',
  'Campaigns influence buying habits, create emotional appeal, and reinforce social trends.',
  'Thoughtful consumption can ultimately reshape consumer priorities.',
].join('\n\n');

function createReplayCollocations() {
  return [
    'shape purchasing decisions',
    'pay attention to',
    'celebrity endorsements',
    'brand loyalty',
    'product awareness',
    'buying habits',
    'emotional appeal',
    'social trends',
    'thoughtful consumption',
    'consumer priorities',
  ].map((phrase) => ({
    phrase,
    phonetic: `/${phrase}/`,
    meaningVi: 'nghia ngan',
  }));
}

/** Serves one reply per call so a test can script what the model returns on each attempt. */
function createSequencedOpenAiClient(responseBodies: unknown[]) {
  let calls = 0;

  return {
    get calls() {
      return calls;
    },
    chat: {
      completions: {
        create: async () => {
          const body = responseBodies[Math.min(calls, responseBodies.length - 1)];
          calls += 1;
          return {
            choices: [
              {
                finish_reason: 'stop',
                message: { content: typeof body === 'string' ? body : JSON.stringify(body) },
              },
            ],
            usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 },
          };
        },
      },
    },
  };
}

function createTimedOutOpenAiClient() {
  let calls = 0;

  return {
    get calls() {
      return calls;
    },
    chat: {
      completions: {
        create: async () => {
          calls += 1;
          throw new OpenAI.APIConnectionTimeoutError();
        },
      },
    },
  };
}

describe('criterion preservation through alignment and persistence', () => {
  it('preserves criterion on a matched inline error example after quote alignment', () => {
    const essay = 'Technology helps people communicate faster and work more efficiently.';
    const errors = [
      {
        category: 'Lexical Resource',
        count: 1,
        examples: [
          {
            text: 'communicate faster',
            correction: 'communicate more quickly',
            explanation: 'More precise word choice.',
            criterion: 'lexicalResource' as const,
          },
        ],
      },
      {
        category: 'Task Response',
        count: 1,
        examples: [
          {
            text: 'work more efficiently',
            correction: 'contribute to greater work efficiency',
            explanation: 'Clearer expression.',
            criterion: 'taskResponse' as const,
          },
        ],
      },
    ];

    const aligned = alignGrammarErrorsToEssay(essay, errors);

    assert.equal(aligned.length, 2);
    assert.equal(aligned[0]!.examples[0]!.criterion, 'lexicalResource');
    assert.equal(aligned[1]!.examples[0]!.criterion, 'taskResponse');
  });

  it('drops unmatched examples but preserves criterion on matched ones in the same category', () => {
    const essay = 'Technology helps people communicate faster.';
    const errors = [
      {
        category: 'Grammar',
        count: 2,
        examples: [
          {
            text: 'communicate faster',
            correction: 'communicate more quickly',
            explanation: 'Fix.',
            criterion: 'grammaticalRange' as const,
          },
          {
            text: 'this quote is not in the essay at all',
            correction: 'fix',
            explanation: 'Fix.',
            criterion: 'grammaticalRange' as const,
          },
        ],
      },
    ];

    const aligned = alignGrammarErrorsToEssay(essay, errors);

    assert.equal(aligned.length, 1);
    assert.equal(aligned[0]!.examples.length, 1);
    assert.equal(aligned[0]!.examples[0]!.criterion, 'grammaticalRange');
  });
});
