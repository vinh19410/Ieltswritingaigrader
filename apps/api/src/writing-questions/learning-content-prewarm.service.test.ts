import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { GUIDE_SCHEMA_VERSION } from '@writebuddy/contracts';
import { LearningContentPrewarmService } from './learning-content-prewarm.service';
import { COLLOCATION_PROMPT_VERSION } from './collocation.service';
import { ValidatedWritingGenerationError } from '../ielts-writing-framework/validated-writing-generation';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';

// Version-current guide cache that still parses against the current Task 2
// framework — the shape the sweep must classify as `cached`.
const VALID_GUIDE_SECTIONS = [
  { kind: 'intro', paraphraseHint: 'p', thesisHint: 't' },
  { kind: 'body', title: 'Body 1', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
  { kind: 'body', title: 'Body 2', topicSentence: 'ts', ideas: [{ idea: 'i', explain: 'e', example: 'ex', effect: 'ef' }] },
  { kind: 'conclusion', summary: 's', restate: 'r' },
  { kind: 'paraphrasing', chains: [['a', 'b']] },
];

interface DocOverrides {
  task?: string;
  type?: string;
  title?: string;
  status?: string;
  imageUrl?: string;
  writingGuide?: { sections: unknown[]; generatedAt: Date; version?: string; visualContentHash?: string };
  collocationSuggestions?: { groups: unknown; generatedAt: Date; version?: string; visualContentHash?: string };
  sampleEssayFrameworks?: Record<string, unknown>;
  visualInventory?: unknown;
}

function makeDoc(overrides: DocOverrides = {}) {
  return {
    _id: new ObjectId(),
    prompt: 'Discuss both views.',
    status: overrides.status ?? 'published',
    task: overrides.task ?? 'task2',
    title: overrides.title ?? 'Published prompt',
    type: overrides.type ?? 'discussion',
    ...(overrides.imageUrl ? { imageUrl: overrides.imageUrl } : {}),
    ...(overrides.writingGuide ? { writingGuide: overrides.writingGuide } : {}),
    ...(overrides.collocationSuggestions
      ? { collocationSuggestions: overrides.collocationSuggestions }
      : {}),
    ...(overrides.sampleEssayFrameworks ? { sampleEssayFrameworks: overrides.sampleEssayFrameworks } : {}),
    ...(overrides.visualInventory ? { visualInventory: overrides.visualInventory } : {}),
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
      writingGuide: { sections: VALID_GUIDE_SECTIONS, generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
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

  it('dry-run counts Task 1 version-current surfaces without inventory as wouldGenerate', async () => {
    const t1Guide = [
      { kind: 't1-introduction', paraphraseHint: 'p' },
      { kind: 't1-overview', visualType: 'map', overviewHint: 'h' },
      { kind: 't1-body', title: 'Body 1', dataGrouping: 'd', comparisonFocus: 'c' },
      { kind: 't1-body', title: 'Body 2', dataGrouping: 'd', comparisonFocus: 'c' },
    ];
    const t1NoInventory = makeDoc({
      task: 'task1',
      type: 'map',
      imageUrl: 'https://cms.youpass.vn/map.png',
      writingGuide: { sections: t1Guide, generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
      collocationSuggestions: { groups: [], generatedAt: new Date(), version: COLLOCATION_PROMPT_VERSION },
    });
    const t2Warm = makeDoc({
      writingGuide: { sections: VALID_GUIDE_SECTIONS, generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
      collocationSuggestions: { groups: [], generatedAt: new Date(), version: COLLOCATION_PROMPT_VERSION },
    });
    const service = makeService({
      docs: [t1NoInventory, t2Warm],
      framework: { isEntryCurrent: () => false },
    });

    const summary = await service.prewarmAll();
    assert.equal(summary.totals['writing-guide'].wouldGenerate, 1);
    assert.equal(summary.totals['writing-guide'].cached, 1);
    assert.equal(summary.totals.collocations.wouldGenerate, 1);
    assert.equal(summary.totals.collocations.cached, 1);
  });

  it('dry-run passes the task filter to the question query', async () => {
    const seenFilters: unknown[] = [];
    const service = makeService({ docs: [], seenFilters });
    await service.prewarmAll({ task: 'task1' });
    assert.deepEqual(seenFilters[0], { status: 'published', task: 'task1' });
  });

  it('limit caps the sweep to the first N questions across all kinds', async () => {
    const docs = [makeDoc({ title: 'q1' }), makeDoc({ title: 'q2' }), makeDoc({ title: 'q3' })];
    const service = makeService({ docs });

    const summary = await service.prewarmAll({ apply: true, limit: 2 });
    // 2 questions × 3 content kinds, never touching the third question.
    assert.equal(summary.records.length, 6);
    assert.ok(summary.records.every((record) => record.questionId !== docs[2]._id.toString()));
    for (const totals of Object.values(summary.totals)) {
      assert.equal(totals.total, 2);
      assert.equal(totals.success, 2);
    }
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
      writingGuide: { sections: VALID_GUIDE_SECTIONS, generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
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

  it('apply calls the guide service for Task 1 when inventory is missing', async () => {
    const t1Guide = [
      { kind: 't1-introduction', paraphraseHint: 'p' },
      { kind: 't1-overview', visualType: 'map', overviewHint: 'h' },
      { kind: 't1-body', title: 'Body 1', dataGrouping: 'd', comparisonFocus: 'c' },
      { kind: 't1-body', title: 'Body 2', dataGrouping: 'd', comparisonFocus: 'c' },
    ];
    let called = false;
    const service = makeService({
      docs: [makeDoc({
        task: 'task1',
        type: 'map',
        imageUrl: 'https://cms.youpass.vn/map.png',
        writingGuide: { sections: t1Guide, generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
      })],
      guide: {
        async getOrGenerateGuide() {
          called = true;
          return { sections: t1Guide };
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    assert.equal(called, true);
    const guideRecord = summary.records.find((record) => record.content === 'writing-guide');
    assert.equal(guideRecord?.detail, 'generated');
  });

  it('dry-run counts a version-current guide with unparseable sections as wouldGenerate', async () => {
    const dirty = makeDoc({
      writingGuide: { sections: [], generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
    });
    const service = makeService({
      docs: [dirty],
      guide: {
        async getOrGenerateGuide() {
          throw new Error('dry-run must not call the guide service');
        },
      },
    });

    const summary = await service.prewarmAll();
    assert.equal(summary.totals['writing-guide'].cached, 0);
    assert.equal(summary.totals['writing-guide'].wouldGenerate, 1);
  });

  it('apply regenerates a version-current guide whose sections fail the framework parse', async () => {
    const doc = makeDoc({
      writingGuide: { sections: [], generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
    });
    const guideCalls: string[] = [];
    const service = makeService({
      docs: [doc],
      guide: {
        async getOrGenerateGuide(id: string) {
          guideCalls.push(id);
          return { questionId: id };
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    assert.equal(guideCalls.length, 1);
    const guideRecord = summary.records.find((record) => record.content === 'writing-guide');
    assert.equal(guideRecord?.status, 'success');
    assert.equal(guideRecord?.detail, 'generated');
    assert.equal(summary.totals['writing-guide'].cached, 0);
    assert.equal(summary.totals['writing-guide'].generated, 1);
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
    const docC = makeDoc({ title: 'C' });
    const service = makeService({
      docs: [docA, docB, docC],
      collocation: {
        async prewarmQuestion(id) {
          if (id === docA._id.toString()) {
            throw new ValidatedWritingGenerationError('essay rejected', true, 2, ['truncated', 'bad_json']);
          }
          if (id === docB._id.toString()) {
            // Shape the validated loop produces when the provider request
            // itself fails: wrapped error, empty issues, cause carried on the
            // providerError field. Must classify as retryable `error` with the
            // real reason — not a reasonless `failed` entry.
            const providerErr = new OpenAI.APIError(
              503,
              { message: 'No available channel for model gpt-5.6-luna' },
              'No available channel for model gpt-5.6-luna',
              undefined,
            );
            throw new ValidatedWritingGenerationError(
              'Writing provider request failed',
              true,
              1,
              [],
              { cause: providerErr },
              providerErr,
            );
          }
          throw new OpenAI.APIError(500, { message: 'provider down' }, 'provider down', undefined);
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    // All questions share one collocation phase; classify by outcome.
    const collocationRecords = summary.records.filter((record) => record.content === 'collocations');
    const failed = collocationRecords.find((record) => record.status === 'failed');
    const errored = collocationRecords.filter((record) => record.status === 'error');
    assert.ok(failed);
    assert.equal(failed.detail, 'validation failed: truncated, bad_json');
    assert.equal(errored.length, 2);
    assert.match(errored[0].detail, /provider request failed: 503 No available channel for model gpt-5.6-luna/);
    assert.match(errored[1].detail, /openai provider error: 500 provider down/);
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

  it('aborts the sweep after sustained consecutive provider errors, with the reason', async () => {
    const docs = Array.from({ length: 10 }, (_, i) => makeDoc({ title: `q${i}` }));
    const providerErr = new OpenAI.APIError(
      503,
      { message: 'No available channel for model gpt-5.6-luna' },
      'No available channel for model gpt-5.6-luna',
      undefined,
    );
    const service = makeService({
      docs,
      guide: {
        async getOrGenerateGuide() {
          throw new ValidatedWritingGenerationError(
            'Writing provider request failed',
            true,
            1,
            [],
            { cause: providerErr },
            providerErr,
          );
        },
      },
      collocation: {
        async prewarmQuestion() {
          throw new Error('collocations phase must not run after a provider-down abort');
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    assert.ok(summary.abortedReason);
    assert.match(summary.abortedReason, /aborted after 10 consecutive provider errors/);
    assert.match(summary.abortedReason, /No available channel for model gpt-5.6-luna/);
    // Only the guide phase ran; nothing after the abort point.
    assert.equal(summary.records.length, 10);
    assert.ok(summary.records.every((record) => record.content === 'writing-guide' && record.status === 'error'));
    assert.equal(summary.totals['writing-guide'].error, 10);
    assert.equal(summary.totals['collocations'].error, 0);
    assert.equal(summary.totals['sample-essay'].error, 0);
  });

  it('does not abort when successes keep resetting the provider-error streak', async () => {
    const docs = Array.from({ length: 12 }, (_, i) => makeDoc({ title: `q${i}` }));
    let guideCall = 0;
    const service = makeService({
      docs,
      guide: {
        async getOrGenerateGuide() {
          guideCall += 1;
          // Alternate error/success: never 10 errors in a row, so the sweep
          // must run to completion across all three phases.
          if (guideCall % 2 === 1) {
            throw new OpenAI.APIError(503, { message: 'transient outage' }, 'transient outage', undefined);
          }
          return { sections: [] };
        },
      },
    });

    const summary = await service.prewarmAll({ apply: true });
    assert.equal(summary.abortedReason, undefined);
    assert.equal(summary.records.length, docs.length * 3);
    assert.equal(summary.totals['writing-guide'].error, 6);
    assert.equal(summary.totals['writing-guide'].generated, 6);
  });

  it('prints the failure reason on each progress line', async () => {
    const providerErr = new OpenAI.APIError(
      503,
      { message: 'No available channel for model gpt-5.6-luna' },
      'No available channel for model gpt-5.6-luna',
      undefined,
    );
    const service = makeService({
      docs: [makeDoc()],
      guide: {
        async getOrGenerateGuide() {
          throw new ValidatedWritingGenerationError(
            'Writing provider request failed',
            true,
            1,
            [],
            { cause: providerErr },
            providerErr,
          );
        },
      },
    });

    const lines: string[] = [];
    const originalError = console.error;
    console.error = (line: string) => {
      lines.push(line);
    };
    try {
      await service.prewarmAll({ apply: true });
    } finally {
      console.error = originalError;
    }
    const guideLine = lines.find((line) => line.includes('[writing-guide]'));
    assert.ok(guideLine, 'guide phase must log a progress line');
    assert.match(guideLine, /error="provider request failed: 503 No available channel for model gpt-5.6-luna/);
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
