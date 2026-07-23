import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { SampleEssayFrameworkService } from './sample-essay-framework.service';

function sentence(label: string, words: number): string {
  return [label, ...Array.from({ length: words - 1 }, () => 'detail')].join(' ') + '.';
}

function buildTask1Response(): string {
  return JSON.stringify({
    sections: [
      { id: 'introduction', content: `${sentence('Introduction', 15)} ${sentence('Context', 15)}` },
      { id: 'overview', content: `${sentence('Overall', 15)} ${sentence('Contrast', 15)}` },
      { id: 'body1', content: sentence('Body', 45) },
      { id: 'body2', content: sentence('Body', 45) },
    ],
  });
}

function buildTask2Sections() {
  return [
    { id: 'introduction', content: `${sentence('Introduction', 20)} ${sentence('Position', 20)}` },
    { id: 'body1', content: Array.from({ length: 5 }, (_, index) => sentence(`Body-one-${index}`, 18)).join(' ') },
    { id: 'body2', content: Array.from({ length: 5 }, (_, index) => sentence(`Body-two-${index}`, 18)).join(' ') },
    { id: 'conclusion', content: `${sentence('Conclusion', 15)} ${sentence('Summary', 15)}` },
  ];
}

describe('SampleEssayFrameworkService', () => {
  it('prewarms Task 1 into a staged version with visual input and awaited telemetry', async () => {
    const questionId = new ObjectId();
    const updates: Array<{ filter: unknown; update: unknown }> = [];
    let logged = false;
    let request: Record<string, unknown> | undefined;
    const question = {
      _id: questionId,
      task: 'task1',
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      imageUrl: 'https://cms.youpass.vn/assets/chart.png',
      status: 'published',
    };
    const db = {
      collection(name: string) {
        assert.equal(name, 'writing_questions');
        return {
          findOne: () => Promise.resolve(question),
          updateOne: (filter: unknown, update: unknown) => {
            updates.push({ filter, update });
            return Promise.resolve({ matchedCount: 1 });
          },
        };
      },
    };
    const service = new SampleEssayFrameworkService(
      db as never,
      { get: (key: string, fallback?: string) => key === 'OPENAI_MODEL' ? 'test-model' : fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => { logged = true; } } as never,
    );
    (service as unknown as { openai: { chat: { completions: { create(value: Record<string, unknown>): Promise<unknown> } } } }).openai = {
      chat: {
        completions: {
          create: async (value) => {
            request = value;
            return {
              choices: [{ message: { content: buildTask1Response() } }],
              usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
            };
          },
        },
      },
    };

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'generated');
    assert.equal(logged, true);
    assert.equal(updates.length, 1);
    assert.match(JSON.stringify(request?.messages), /image_url/);
    assert.match(JSON.stringify(updates[0]?.update), /sampleEssayFrameworks\.v1/);
  });

  it('skips a staged entry when framework and semantic source identity match', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views.',
      status: 'published',
      sampleEssayFrameworks: {
        v1: {
          sourceHash: 'placeholder',
          generatedAt: new Date(),
          sections: buildTask2Sections(),
        },
      },
    };
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      { get: (_key: string, fallback?: string) => fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => {} } as never,
    );
    question.sampleEssayFrameworks.v1.sourceHash = createSampleSourceHash(question);
    let calls = 0;
    (service as unknown as { openai: { chat: { completions: { create(): Promise<unknown> } } } }).openai = {
      chat: { completions: { create: async () => { calls += 1; return {}; } } },
    };

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'cached');
    assert.equal(calls, 0);
  });

  it('activates a complete staged version and rolls back through compare-and-swap config updates', async () => {
    const question = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'opinion',
      title: 'Prompt',
      prompt: 'To what extent do you agree?',
      status: 'published',
      sampleEssayFrameworks: {
        v2: {
          sourceHash: '',
          generatedAt: new Date(),
          sections: buildTask2Sections(),
        },
      },
    };
    question.sampleEssayFrameworks.v2.sourceHash = createSampleSourceHash(question);
    let config = { _id: 'active' as const, activeVersion: 'v1', previousVersion: 'legacy' };
    const updates: Array<{ filter: Record<string, unknown>; update: Record<string, unknown> }> = [];
    const service = new SampleEssayFrameworkService(
      {
        collection(name: string) {
          if (name === 'writing_questions') {
            return { find: () => ({ toArray: () => Promise.resolve([question]) }) };
          }
          return {
            findOne: () => Promise.resolve({ ...config }),
            updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => {
              updates.push({ filter, update });
              const set = update.$set as Record<string, unknown> | undefined;
              const unset = update.$unset as Record<string, unknown> | undefined;
              config = { ...config, ...set } as typeof config;
              if (unset?.activeVersion) delete (config as { activeVersion?: string }).activeVersion;
              if (unset?.previousVersion) delete (config as { previousVersion?: string }).previousVersion;
              return Promise.resolve({ matchedCount: 1, upsertedCount: 0 });
            },
          };
        },
      } as never,
      { get: (_key: string, fallback?: string) => fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => {} } as never,
    );

    const activated = await service.activateFramework('v2');
    assert.equal(activated, true);
    assert.equal(config.activeVersion, 'v2');
    assert.equal(config.previousVersion, 'v1');
    assert.deepEqual(updates[0]?.filter, { _id: 'active', activeVersion: 'v1' });

    const rolledBack = await service.rollbackFramework();
    assert.equal(rolledBack, 'v1');
    assert.equal(config.activeVersion, 'v1');
    assert.equal(config.previousVersion, 'v2');
    assert.deepEqual(updates[1]?.filter, { _id: 'active', activeVersion: 'v2' });
  });

  it('round-trips legacy state without reviving a stale previous version', async () => {
    const question = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'opinion',
      title: 'Prompt',
      prompt: 'To what extent do you agree?',
      status: 'published',
      sampleEssayFrameworks: {
        v2: { sourceHash: '', generatedAt: new Date(), sections: buildTask2Sections() },
      },
    };
    question.sampleEssayFrameworks.v2.sourceHash = createSampleSourceHash(question);
    let config: { _id: 'active'; activeVersion?: string; previousVersion?: string; updatedAt?: Date } = {
      _id: 'active',
      previousVersion: 'stale-v1',
    };
    const service = new SampleEssayFrameworkService(
      {
        collection(name: string) {
          if (name === 'writing_questions') {
            return { find: () => ({ toArray: () => Promise.resolve([question]) }) };
          }
          return {
            findOne: () => Promise.resolve({ ...config }),
            updateOne: (_filter: unknown, update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown> }) => {
              config = { ...config, ...update.$set };
              if (update.$unset?.activeVersion) delete config.activeVersion;
              if (update.$unset?.previousVersion) delete config.previousVersion;
              return Promise.resolve({ matchedCount: 1, upsertedCount: 0 });
            },
          };
        },
      } as never,
      { get: (_key: string, fallback?: string) => fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => {} } as never,
    );

    assert.equal(await service.activateFramework('v2'), true);
    assert.equal(config.activeVersion, 'v2');
    assert.equal(config.previousVersion, undefined);
    assert.equal(await service.rollbackFramework(), null);
    assert.equal(config.activeVersion, undefined);
    assert.equal(config.previousVersion, undefined);
  });

  it('fails activation when another process changes the active config first', async () => {
    const question = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'opinion',
      title: 'Prompt',
      prompt: 'To what extent do you agree?',
      status: 'published',
      sampleEssayFrameworks: {
        v2: { sourceHash: '', generatedAt: new Date(), sections: buildTask2Sections() },
      },
    };
    question.sampleEssayFrameworks.v2.sourceHash = createSampleSourceHash(question);
    const service = new SampleEssayFrameworkService(
      {
        collection(name: string) {
          if (name === 'writing_questions') {
            return { find: () => ({ toArray: () => Promise.resolve([question]) }) };
          }
          return {
            findOne: () => Promise.resolve({ _id: 'active', activeVersion: 'v1' }),
            updateOne: () => Promise.resolve({ matchedCount: 0, upsertedCount: 0 }),
          };
        },
      } as never,
      { get: (_key: string, fallback?: string) => fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => {} } as never,
    );

    await assert.rejects(() => service.activateFramework('v2'), /activation conflict/u);
  });

  it('treats a matching-hash staged entry as incomplete when its structure is malformed', async () => {
    const question = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'opinion',
      title: 'Prompt',
      prompt: 'To what extent do you agree?',
      status: 'published',
      sampleEssayFrameworks: {
        v2: { sourceHash: '', generatedAt: new Date(), sections: [] },
      },
    };
    question.sampleEssayFrameworks.v2.sourceHash = createSampleSourceHash(question);
    const service = new SampleEssayFrameworkService(
      {
        collection(name: string) {
          if (name === 'writing_questions') {
            return { find: () => ({ toArray: () => Promise.resolve([question]) }) };
          }
          throw new Error(`Unexpected collection ${name}`);
        },
      } as never,
      { get: (_key: string, fallback?: string) => fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => {} } as never,
    );

    await assert.rejects(() => service.activateFramework('v2'), /missing=1/u);
  });

  it('reports an idempotent activation so deploy rollback does not move an unchanged pointer', async () => {
    const question = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'opinion',
      title: 'Prompt',
      prompt: 'To what extent do you agree?',
      status: 'published',
      sampleEssayFrameworks: {
        v2: { sourceHash: '', generatedAt: new Date(), sections: buildTask2Sections() },
      },
    };
    question.sampleEssayFrameworks.v2.sourceHash = createSampleSourceHash(question);
    let updates = 0;
    const service = new SampleEssayFrameworkService(
      {
        collection(name: string) {
          if (name === 'writing_questions') {
            return { find: () => ({ toArray: () => Promise.resolve([question]) }) };
          }
          return {
            findOne: () => Promise.resolve({ _id: 'active', activeVersion: 'v2', previousVersion: 'v1' }),
            updateOne: () => { updates += 1; return Promise.resolve({ matchedCount: 1 }); },
          };
        },
      } as never,
      { get: (_key: string, fallback?: string) => fallback ?? 'test-value' } as never,
      { logUsageAsync: async () => {} } as never,
    );

    assert.equal(await service.activateFramework('v2'), false);
    assert.equal(updates, 0);
  });
});
