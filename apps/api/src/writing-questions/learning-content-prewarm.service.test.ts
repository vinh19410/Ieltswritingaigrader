import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { GUIDE_SCHEMA_VERSION } from '@writebuddy/contracts';
import { LearningContentPrewarmService } from './learning-content-prewarm.service';
import { COLLOCATION_PROMPT_VERSION } from './collocation.service';
import { ValidatedWritingGenerationError } from '../ielts-writing-framework/validated-writing-generation';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';

interface DocOverrides {
  task?: string;
  type?: string;
  title?: string;
  status?: string;
  writingGuide?: { sections: unknown[]; generatedAt: Date; version?: string };
  collocationSuggestions?: { groups: unknown; generatedAt: Date; version?: string };
  sampleEssayFrameworks?: Record<string, unknown>;
}

function makeDoc(overrides: DocOverrides = {}) {
  return {
    _id: new ObjectId(),
    prompt: 'Discuss both views.',
    status: overrides.status ?? 'published',
    task: overrides.task ?? 'task2',
    title: overrides.title ?? 'Published prompt',
    type: overrides.type ?? 'discussion',
    ...(overrides.writingGuide ? { writingGuide: overrides.writingGuide } : {}),
    ...(overrides.collocationSuggestions
      ? { collocationSuggestions: overrides.collocationSuggestions }
      : {}),
    ...(overrides.sampleEssayFrameworks ? { sampleEssayFrameworks: overrides.sampleEssayFrameworks } : {}),
  };
}

function makeDb(docs: unknown[], seenFilters: unknown[] = []) {
  const collection = {
    find(filter: Record<string, unknown>) {
      seenFilters.push(filter);
      return {
        async toArray() {
          return docs.filter((doc) => {
            const record = doc as Record<string, unknown>;
            if (filter.status !== undefined && record.status !== filter.status) return false;
            if (filter.task !== undefined && record.task !== filter.task) return false;
            return true;
          });
        },
      };
    },
  };
  return { collection: () => collection };
}

type GuideStub = { getOrGenerateGuide: (id: string) => Promise<unknown> };
type CollocationStub = { prewarmQuestion: (id: string) => Promise<'cached' | 'generated'> };
type FrameworkStub = {
  isEntryCurrent: (doc: unknown, version: string) => boolean;
  prewarmQuestion: (id: string, version: string) => Promise<{ status: 'cached' | 'generated' }>;
};

function makeService(deps: {
  docs: unknown[];
  guide?: Partial<GuideStub>;
  collocation?: Partial<CollocationStub>;
  framework?: Partial<FrameworkStub>;
  seenFilters?: unknown[];
}) {
  const guide: GuideStub = {
    async getOrGenerateGuide(id: string) {
      return { questionId: id, sections: [], generatedAt: new Date().toISOString(), version: GUIDE_SCHEMA_VERSION };
    },
    ...deps.guide,
  };
  const collocation: CollocationStub = {
    async prewarmQuestion() {
      return 'generated';
    },
    ...deps.collocation,
  };
  const framework: FrameworkStub = {
    isEntryCurrent: (doc) =>
      Boolean((doc as { sampleEssayFrameworks?: Record<string, unknown> }).sampleEssayFrameworks?.[IELTS_WRITING_FRAMEWORK_VERSION]),
    async prewarmQuestion() {
      return { status: 'generated' };
    },
    ...deps.framework,
  };
  return new LearningContentPrewarmService(
    makeDb(deps.docs, deps.seenFilters) as never,
    guide as never,
    collocation as never,
    framework as never,
  );
}

describe('LearningContentPrewarmService', () => {
  it('dry-run inventories cached vs wouldGenerate per content kind without AI calls', async () => {
    const warmDoc = makeDoc({
      writingGuide: { sections: [], generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
      collocationSuggestions: { groups: [], generatedAt: new Date(), version: COLLOCATION_PROMPT_VERSION },
      sampleEssayFrameworks: { [IELTS_WRITING_FRAMEWORK_VERSION]: { sections: [] } },
    });
    const coldDoc = makeDoc();
    const service = makeService({
      docs: [warmDoc, coldDoc],
      guide: {
        async getOrGenerateGuide() {
          throw new Error('dry-run must not call the guide service');
        },
      },
      collocation: {
        async prewarmQuestion() {
          throw new Error('dry-run must not call the collocation service');
        },
      },
      framework: {
        async prewarmQuestion() {
          throw new Error('dry-run must not call the essay service');
        },
      },
    });

    const summary = await service.prewarmAll();
    assert.equal(summary.mode, 'dry-run');
    assert.equal(summary.records.length, 0);
    for (const totals of Object.values(summary.totals)) {
      assert.equal(totals.cached, 1);
      assert.equal(totals.wouldGenerate, 1);
      assert.equal(totals.total, 2);
    }
  });

  it('dry-run passes the task filter to the question query', async () => {
    const seenFilters: unknown[] = [];
    const service = makeService({ docs: [], seenFilters });
    await service.prewarmAll({ task: 'task1' });
    assert.deepEqual(seenFilters[0], { status: 'published', task: 'task1' });
  });

  it('apply runs guide, then collocations, then sample essay per question', async () => {
    const doc = makeDoc();
    const order: string[] = [];
    const service = makeService({
      docs: [doc],
      guide: { async getOrGenerateGuide(id) { order.push(`guide:${id}`); return { questionId: id }; } },
      collocation: { async prewarmQuestion(id) { order.push(`collocations:${id}`); return 'generated'; } },
      framework: {
        async prewarmQuestion(id, version) { order.push(`essay:${id}:${version}`); return { status: 'generated' }; },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    const id = doc._id.toString();
    assert.deepEqual(order, [
      `guide:${id}`,
      `collocations:${id}`,
      `essay:${id}:${IELTS_WRITING_FRAMEWORK_VERSION}`,
    ]);
    assert.equal(summary.records.length, 3);
    for (const record of summary.records) {
      assert.equal(record.status, 'success');
      assert.equal(record.detail, 'generated');
    }
  });

  it('apply skips the guide AI call when the enumerated doc version is current', async () => {
    const doc = makeDoc({
      writingGuide: { sections: [], generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
    });
    const service = makeService({
      docs: [doc],
      guide: {
        async getOrGenerateGuide() {
          throw new Error('cached guide must not reach the guide service');
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    const guideRecord = summary.records.find((record) => record.content === 'writing-guide');
    assert.equal(guideRecord?.status, 'success');
    assert.equal(guideRecord?.detail, 'cached');
    assert.equal(summary.totals['writing-guide'].cached, 1);
    assert.equal(summary.totals['writing-guide'].generated, 0);
  });

  it('marks a missing guide response as failed with a reason', async () => {
    const doc = makeDoc();
    const service = makeService({
      docs: [doc],
      guide: { async getOrGenerateGuide() { return null; } },
    });

    const summary = await service.prewarmAll({ apply: true });
    const guideRecord = summary.records.find((record) => record.content === 'writing-guide');
    assert.equal(guideRecord?.status, 'failed');
    assert.equal(guideRecord?.detail, 'Question not found');
  });

  it('classifies validation errors as failed and provider errors as error', async () => {
    const docA = makeDoc();
    const docB = makeDoc({ title: 'B' });
    const service = makeService({
      docs: [docA, docB],
      collocation: {
        async prewarmQuestion(id) {
          if (id === docA._id.toString()) {
            throw new ValidatedWritingGenerationError('essay rejected', true, 2, ['truncated', 'bad_json']);
          }
          throw new OpenAI.APIError(500, { message: 'provider down' }, 'provider down', undefined);
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    // Both questions share one collocation phase; classify by outcome.
    const collocationRecords = summary.records.filter((record) => record.content === 'collocations');
    const failed = collocationRecords.find((record) => record.status === 'failed');
    const errored = collocationRecords.find((record) => record.status === 'error');
    assert.ok(failed);
    assert.equal(failed.detail, 'validation failed: truncated, bad_json');
    assert.ok(errored);
    assert.match(errored.detail, /provider down/);
  });

  it('apply with batchSize=2 processes a batch concurrently', async () => {
    const docs = [makeDoc(), makeDoc()];
    let inFlight = 0;
    let maxInFlight = 0;
    const service = makeService({
      docs,
      guide: {
        async getOrGenerateGuide() {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await new Promise((resolve) => setTimeout(resolve, 10));
          inFlight -= 1;
          return { sections: [] };
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true, batchSize: 2 });
    assert.equal(summary.totals['writing-guide'].generated, 2);
    assert.equal(maxInFlight, 2);
  });


  it('fails fast on an invalid --essay-version before any question loads', async () => {
    const service = makeService({ docs: [] });
    await assert.rejects(
      () => service.prewarmAll({ apply: true, essayVersion: 'bad version!' }),
      /Invalid framework version/,
    );
  });

  it('refuses to run when NODE_ENV=production', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const service = makeService({ docs: [] });
      await assert.rejects(
        () => service.prewarmAll({ apply: true }),
        /local-only/,
      );
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });
});
