import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import type { CollocationGroup, GuideSection } from '@writebuddy/contracts';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { SampleEssayFrameworkService } from './sample-essay-framework.service';

function testConfig(overrides: Record<string, string | undefined> = {}) {
  const values: Record<string, string | undefined> = {
    OPENAI_API_KEY: 'test-key',
    ...overrides,
  };
  return { get: (key: string) => values[key] };
}

function sentence(label: string, words: number): string {
  return [label, ...Array.from({ length: words - 1 }, () => 'detail')].join(' ') + '.';
}

const COLLOCATIONS: CollocationGroup[] = [
  {
    category: 'Chính sách',
    items: [
      { phrase: 'allocate public funding', meaning: 'phân bổ ngân sách' },
      { phrase: 'impose strict regulations', meaning: 'áp quy định chặt' },
      { phrase: 'deliver long-term value', meaning: 'mang giá trị lâu dài' },
      { phrase: 'boost community health', meaning: 'nâng sức khỏe cộng đồng' },
    ],
  },
];

/** Fresh guide per test so mutation in one test cannot leak into another. */
function buildTask2Guide(): GuideSection[] {
  return [
    { kind: 'intro', paraphraseHint: 'Giới thiệu tranh luận', thesisHint: 'Ưu tiên cơ sở cộng đồng' },
    {
      kind: 'body',
      title: 'Body 1',
      topicSentence: 'Elite facilities drive national prestige',
      ideas: [{ idea: 'international success', explain: 'raises profile', example: 'olympic medals', effect: 'inspires youth' }],
      collocations: [],
    },
    {
      kind: 'body',
      title: 'Body 2',
      topicSentence: 'Community facilities matter more',
      ideas: [{ idea: 'public health', explain: 'daily access', example: 'local pitches', effect: 'lower costs' }],
      collocations: [],
    },
    { kind: 'conclusion', summary: 'Tóm tắt', restate: 'Khẳng định lại' },
    { kind: 'paraphrasing', chains: [['funding rises', 'programmes expand']] },
  ];
}

function buildTask2Sections(): ReturnType<typeof JSON.parse> {
  return [
    { id: 'introduction', content: `${sentence('Introduction', 20)} ${sentence('Position', 20)}` },
    { id: 'body1', content: Array.from({ length: 5 }, (_, index) => sentence(`Body-one-${index}`, 18)).join(' ') },
    { id: 'body2', content: Array.from({ length: 5 }, (_, index) => sentence(`Body-two-${index}`, 18)).join(' ') },
    { id: 'conclusion', content: `${sentence('Conclusion', 15)} ${sentence('Summary', 15)}` },
  ];
}

/** Structurally valid Task 2 essay that weaves in 4 listed collocations. */
function buildAnchoredTask2Sections(): ReturnType<typeof JSON.parse> {
  return [
    { id: 'introduction', content: `${sentence('Introduction', 23)} ${sentence('Position', 23)}` },
    {
      id: 'body1',
      content: [
        sentence('First-body-claim', 18),
        sentence('First-body-explain', 18),
        'Local councils that allocate public funding to grassroots clubs can deliver long-term value for ordinary families.',
        sentence('First-body-effect', 18),
      ].join(' '),
    },
    {
      id: 'body2',
      content: [
        sentence('Second-body-claim', 18),
        sentence('Second-body-explain', 18),
        'Cities that impose strict regulations on stadium spending can boost community health.',
        sentence('Second-body-effect', 18),
      ].join(' '),
    },
    { id: 'conclusion', content: `${sentence('Conclusion', 15)} ${sentence('Summary', 15)}` },
  ];
}

function buildTask1Response(): string {
  // Task 1 introductions are a single-sentence paraphrase; the one long
  // sentence keeps the essay above the generation-mode word floor.
  return JSON.stringify({
    sections: [
      { id: 'introduction', content: sentence('Introduction', 30) },
      { id: 'overview', content: `${sentence('Overall', 15)} ${sentence('Contrast', 15)}` },
      { id: 'body1', content: sentence('Body', 45) },
      { id: 'body2', content: sentence('Body', 45) },
    ],
  });
}

const T1_INVENTORY = {
  visualType: 'no-change' as const,
  features: [{ label: 'concerts', change: 'unchanged' as const }],
  imageContentHash: 'inv-hash',
  imageUrl: 'https://cms.youpass.vn/assets/chart.png',
  generatedAt: new Date('2026-08-18T00:00:00.000Z'),
  version: '2026-08-18-v1',
};

/** No-op teaching-surface deps: anchored content comes from the question doc. */
function depStubs(): [never, never] {
  return [
    { getOrGenerateGuide: async () => null } as never,
    { getOrGenerateSuggestions: async () => null } as never,
  ];
}

function stubModel(service: SampleEssayFrameworkService, respond: (value: Record<string, unknown>) => Promise<string>) {
  (service as unknown as { openai: { chat: { completions: { create(value: Record<string, unknown>): Promise<unknown> } } } }).openai = {
    chat: {
      completions: {
        create: async (value) => {
          const content = await respond(value);
          return {
            choices: [{ message: { content } }],
            usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
          };
        },
      },
    },
  };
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
      visualInventory: T1_INVENTORY,
      collocationSuggestions: {
        groups: [],
        generatedAt: new Date(),
        version: '2026-08-15-v1',
        visualContentHash: 'inv-hash',
      },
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
      testConfig({ LEARNING_CONTENT_MODEL: 'test-model' }) as never,
      { logUsageAsync: async () => { logged = true; } } as never,
      ...depStubs(),
    );
    stubModel(service, async (value) => {
      request = value;
      return buildTask1Response();
    });

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'generated');
    assert.equal(logged, true);
    assert.equal(updates.length, 1);
    assert.doesNotMatch(JSON.stringify(request?.messages), /image_url/);
    assert.match(JSON.stringify(request?.messages), /untrusted-visual-inventory/);
    assert.equal(request?.model, 'test-model');
    assert.match(JSON.stringify(updates[0]?.update), /sampleEssayFrameworks\.v1/u);
  });

  it('flattens Task 1 visual and uses official token fields on api.deepseek.com', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task1',
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      imageUrl: 'https://cms.youpass.vn/assets/chart.png',
      status: 'published',
      visualInventory: T1_INVENTORY,
      collocationSuggestions: {
        groups: [],
        generatedAt: new Date(),
        version: '2026-08-15-v1',
        visualContentHash: 'inv-hash',
      },
    };
    const db = {
      collection() {
        return {
          findOne: () => Promise.resolve(question),
          updateOne: () => Promise.resolve({ matchedCount: 1 }),
        };
      },
    };
    const service = new SampleEssayFrameworkService(
      db as never,
      testConfig({
        LEARNING_CONTENT_BASE_URL: 'https://api.deepseek.com',
        LEARNING_CONTENT_API_KEY: 'sk-deepseek',
      }) as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    let request: Record<string, unknown> | undefined;
    stubModel(service, async (value) => {
      request = value;
      return buildTask1Response();
    });

    await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.doesNotMatch(JSON.stringify(request?.messages), /image_url/);
    assert.match(JSON.stringify(request?.messages), /untrusted-visual-inventory/);
    const messages = (request?.messages ?? []) as Array<{ content: unknown }>;
    for (const message of messages) {
      assert.equal(typeof message.content, 'string');
    }
    assert.equal(request?.max_tokens, 8000);
    assert.equal(request?.max_completion_tokens, undefined);
    assert.deepEqual(request?.thinking, { type: 'disabled' });
    assert.equal(request?.model, 'deepseek-v4-flash');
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
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
      sampleEssayFrameworks: {
        v1: {
          sourceHash: 'placeholder',
          generatedAt: new Date(),
          sections: buildTask2Sections(),
        },
      },
    };
    question.sampleEssayFrameworks.v1.sourceHash = createSampleSourceHash(question);
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    let calls = 0;
    stubModel(service, async () => {
      calls += 1;
      return '{}';
    });

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'cached');
    assert.equal(calls, 0);
  });

  it('regenerates when the anchored guide changes but the question stays identical', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views.',
      status: 'published',
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
      sampleEssayFrameworks: {
        v1: { sourceHash: 'placeholder', generatedAt: new Date(), sections: buildTask2Sections() },
      },
    };
    question.sampleEssayFrameworks.v1.sourceHash = createSampleSourceHash(question);
    // Guide regenerates between the cached write and this read.
    (question.writingGuide.sections[1] as { topicSentence: string }).topicSentence = 'Community facilities matter more';
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question), updateOne: () => Promise.resolve({ matchedCount: 1 }) }) } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    let calls = 0;
    stubModel(service, async () => {
      calls += 1;
      return JSON.stringify({ sections: buildAnchoredTask2Sections() });
    });

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'generated');
    assert.equal(calls, 1);
  });

  it('anchors the prompt on the cached guide skeleton and collocation list', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views about sports funding.',
      status: 'published',
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
    };
    let request: Record<string, unknown> | undefined;
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question), updateOne: () => Promise.resolve({ matchedCount: 1 }) }) } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    stubModel(service, async (value) => {
      request = value;
      return JSON.stringify({ sections: buildAnchoredTask2Sections() });
    });

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'generated');
    const messages = JSON.stringify(request?.messages);
    assert.match(messages, /ANCHORING: the teacher guide/u);
    assert.match(messages, /Elite facilities drive national prestige/u);
    assert.match(messages, /teacher-guide-data/u);
    assert.match(messages, /allocate public funding/u);
  });

  it('generates the essay without a collocation anchor when collocation generation fails', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task1' as const,
      type: 'line graph',
      title: 'Chart',
      prompt: 'Compare the figures.',
      imageUrl: 'https://cms.youpass.vn/assets/chart.png',
      status: 'published',
      writingGuide: {
        sections: [
          { kind: 't1-introduction', paraphraseHint: 'p' },
          { kind: 't1-overview', visualType: 'changes-over-time', overviewHint: 'h' },
          { kind: 't1-body', title: 'Body 1', dataGrouping: 'd', comparisonFocus: 'c' },
          { kind: 't1-body', title: 'Body 2', dataGrouping: 'd', comparisonFocus: 'c' },
        ],
        generatedAt: new Date(),
        version: 'v',
      },
    };
    let request: Record<string, unknown> | undefined;
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question), updateOne: () => Promise.resolve({ matchedCount: 1 }) }) } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      { getOrGenerateGuide: async () => null } as never,
      { getOrGenerateSuggestions: async () => { throw new Error('collocation provider down'); } } as never,
    );
    stubModel(service, async (value) => {
      request = value;
      return buildTask1Response();
    });

    await assert.rejects(
      () => service.prewarmQuestion(questionId.toString(), 'v1'),
      /collocation provider down/,
    );
    assert.equal(request, undefined);
  });

  it('drops an unparseable collocation cache instead of crashing the essay', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views.',
      status: 'published',
      writingGuide: {
        sections: buildTask2Guide(),
        generatedAt: new Date(),
        version: 'v',
      },
      // Structurally-bad cache: regeneration throws (stub below), so the old
      // shape stays on the doc and anchoring must drop it, not cast it.
      collocationSuggestions: { groups: { broken: true }, generatedAt: new Date('2026-08-01') },
    };
    let request: Record<string, unknown> | undefined;
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question), updateOne: () => Promise.resolve({ matchedCount: 1 }) }) } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      { getOrGenerateGuide: async () => null } as never,
      { getOrGenerateSuggestions: async () => { throw new Error('collocation provider down'); } } as never,
    );
    stubModel(service, async (value) => {
      request = value;
      return JSON.stringify({ sections: buildTask2Sections() });
    });

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'generated');
    assert.doesNotMatch(JSON.stringify(request?.messages), /collocation-list-data/);
  });

  it('repairs once when the essay ignores the collocation list, then accepts the fixed essay', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views about sports funding.',
      status: 'published',
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
    };
    const issues: string[] = [];
    let attempt = 0;
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question), updateOne: () => Promise.resolve({ matchedCount: 1 }) }) } as never,
      testConfig() as never,
      {
        logUsageAsync: async (entry: { success: boolean; error?: string }) => {
          if (!entry.success) issues.push(entry.error ?? '');
        },
      } as never,
      ...depStubs(),
    );
    stubModel(service, async (value) => {
      attempt += 1;
      if (attempt === 1) return JSON.stringify({ sections: buildTask2Sections() });
      assert.match(JSON.stringify(value.messages), /Weave in more collocation phrases verbatim/u);
      return JSON.stringify({ sections: buildAnchoredTask2Sections() });
    });

    const result = await service.prewarmQuestion(questionId.toString(), 'v1');

    assert.equal(result.status, 'generated');
    assert.equal(attempt, 2);
    assert.match(issues.join('|'), /collocation_usage/u);
  });

  it('fails after one repair when the essay still misses collocations', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views about sports funding.',
      status: 'published',
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
    };
    const service = new SampleEssayFrameworkService(
      { collection: () => ({ findOne: () => Promise.resolve(question), updateOne: () => Promise.resolve({ matchedCount: 1 }) }) } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    stubModel(service, async () => JSON.stringify({ sections: buildTask2Sections() }));

    await assert.rejects(
      () => service.prewarmQuestion(questionId.toString(), 'v1'),
      /remained structurally invalid after one repair/u,
    );
  });

  it('refuses to overwrite the framework entry when an admin edit lands mid-generation', async () => {
    const questionId = new ObjectId();
    // Live doc the fake DB serves; the model stub mutates it mid-run to
    // simulate an admin essay PATCH committing while the AI is still working.
    const liveDoc = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views.',
      status: 'published',
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
      sampleEssayFrameworks: {} as Record<string, { sourceHash: string; sections: unknown[]; generatedAt: Date }>,
    };
    const updates: Array<{ filter: Record<string, unknown>; update: Record<string, unknown> }> = [];
    const entryHashKey = 'sampleEssayFrameworks.v1.sourceHash';
    const service = new SampleEssayFrameworkService(
      {
        collection: () => ({
          findOne: () => Promise.resolve({ ...liveDoc, sampleEssayFrameworks: { ...liveDoc.sampleEssayFrameworks } }),
          // Mongo-faithful enough for the persist path: evaluate the sourceHash
          // CAS clause instead of rubber-stamping matchedCount 1.
          updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => {
            updates.push({ filter, update });
            const clauses = filter.$or as Array<Record<string, unknown>>;
            const stored = liveDoc.sampleEssayFrameworks.v1?.sourceHash;
            const hashUnchanged = clauses.some((clause) => {
              const condition = clause[entryHashKey];
              return typeof condition === 'object' && condition !== null && '$exists' in condition
                ? stored === undefined
                : stored === condition;
            });
            return Promise.resolve({ matchedCount: hashUnchanged ? 1 : 0 });
          },
        }),
      } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    stubModel(service, async () => {
      // Admin commit lands while the model is still generating.
      liveDoc.sampleEssayFrameworks.v1 = {
        sourceHash: 'admin-edited-hash',
        sections: buildTask2Sections(),
        generatedAt: new Date(),
      };
      return JSON.stringify({ sections: buildAnchoredTask2Sections() });
    });

    await assert.rejects(
      () => service.prewarmQuestion(questionId.toString(), 'v1'),
      /Question source changed during generation/u,
    );
    assert.equal(updates.length, 1, 'the refused persist must still be attempted exactly once');
    // The admin's entry survives: the AI result must not have replaced it.
    assert.equal(liveDoc.sampleEssayFrameworks.v1?.sourceHash, 'admin-edited-hash');
    const casClauses = updates[0]?.filter.$or as Array<Record<string, unknown>>;
    assert.ok(
      casClauses?.some((clause) => typeof clause[entryHashKey] === 'string'),
      'persist filter must pin the entry hash this generation anchored to',
    );
  });

  it('refuses to overwrite when an admin content edit keeps the same source hash', async () => {
    const questionId = new ObjectId();
    // The entry carries the CURRENT source hash but unparseable sections, so
    // generation proceeds; mid-run an admin fixes the essay text. Sources are
    // untouched, so the admin write keeps the same hash and only bumps
    // `generatedAt` — the persist must be refused on that second anchor.
    const baseDoc = {
      _id: questionId,
      task: 'task2' as const,
      type: 'discussion',
      title: 'Prompt',
      prompt: 'Discuss both views.',
      status: 'published',
      writingGuide: { sections: buildTask2Guide(), generatedAt: new Date(), version: '2' },
      collocationSuggestions: { groups: COLLOCATIONS, generatedAt: new Date() },
    };
    const currentHash = createSampleSourceHash(baseDoc as never);
    const startedAt = new Date('2026-08-17T00:00:00.000Z');
    const liveDoc = {
      ...baseDoc,
      sampleEssayFrameworks: {
        v1: { sourceHash: currentHash, sections: [{ id: 'introduction' }], generatedAt: startedAt },
      } as Record<string, { sourceHash: string; sections: unknown[]; generatedAt: Date }>,
    };
    const updates: Array<{ filter: Record<string, unknown>; update: Record<string, unknown> }> = [];
    const entryHashKey = 'sampleEssayFrameworks.v1.sourceHash';
    const entryGeneratedAtKey = 'sampleEssayFrameworks.v1.generatedAt';
    const service = new SampleEssayFrameworkService(
      {
        collection: () => ({
          findOne: () => Promise.resolve({ ...liveDoc, sampleEssayFrameworks: { ...liveDoc.sampleEssayFrameworks } }),
          // Mongo-faithful enough for the persist path: evaluate the full CAS
          // clause (hash AND generatedAt anchors) instead of rubber-stamping.
          updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => {
            updates.push({ filter, update });
            const clauses = filter.$or as Array<Record<string, unknown>>;
            const entry = liveDoc.sampleEssayFrameworks.v1;
            const anchorsMatch = clauses.some((clause) => {
              const hashCondition = clause[entryHashKey];
              const hashOk = typeof hashCondition === 'object' && hashCondition !== null && '$exists' in hashCondition
                ? entry === undefined
                : entry?.sourceHash === hashCondition;
              const generatedAtOk = entryGeneratedAtKey in clause
                ? entry?.generatedAt === clause[entryGeneratedAtKey]
                : true;
              return hashOk && generatedAtOk;
            });
            return Promise.resolve({ matchedCount: anchorsMatch ? 1 : 0 });
          },
        }),
      } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    const adminSections = buildTask2Sections();
    stubModel(service, async () => {
      // Admin content edit lands while the model is still generating: same
      // hash, fresh generatedAt, human-QC'd sections.
      liveDoc.sampleEssayFrameworks.v1 = {
        sourceHash: currentHash,
        sections: adminSections,
        generatedAt: new Date('2026-08-17T01:00:00.000Z'),
      };
      return JSON.stringify({ sections: buildAnchoredTask2Sections() });
    });

    await assert.rejects(
      () => service.prewarmQuestion(questionId.toString(), 'v1'),
      /Question source changed during generation/u,
    );
    assert.equal(updates.length, 1, 'the refused persist must still be attempted exactly once');
    // The admin's edit survives: same hash, their sections, their timestamp.
    assert.equal(liveDoc.sampleEssayFrameworks.v1?.sourceHash, currentHash);
    assert.deepEqual(liveDoc.sampleEssayFrameworks.v1?.sections, adminSections);
    assert.equal(
      (liveDoc.sampleEssayFrameworks.v1?.generatedAt as Date).toISOString(),
      '2026-08-17T01:00:00.000Z',
    );
    const casClauses = updates[0]?.filter.$or as Array<Record<string, unknown>>;
    assert.ok(
      casClauses?.some((clause) => typeof clause[entryHashKey] === 'string' && entryGeneratedAtKey in clause),
      'persist filter must pin both the entry hash and generatedAt this generation anchored to',
    );
  });

  it('continues prewarm across a question that exhausts generation and reports it as failed', async () => {
    const stuckQuestion = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'discussion',
      title: 'Stuck',
      prompt: 'Discuss both views and give your own opinion about government sports funding priorities for elite athletes.',
      status: 'published',
    };
    const healthyQuestion = {
      _id: new ObjectId(),
      task: 'task2' as const,
      type: 'opinion',
      title: 'Healthy',
      prompt: 'To what extent do you agree that public transport should be free?',
      status: 'published',
    };
    const questions = [stuckQuestion, healthyQuestion];
    const overLimitSections = [
      { id: 'introduction', content: `${sentence('Introduction', 25)} ${sentence('Position', 25)}` },
      { id: 'body1', content: Array.from({ length: 7 }, (_, index) => sentence(`Body-one-${index}`, 30)).join(' ') },
      { id: 'body2', content: Array.from({ length: 7 }, (_, index) => sentence(`Body-two-${index}`, 30)).join(' ') },
      { id: 'conclusion', content: `${sentence('Conclusion', 20)} ${sentence('Summary', 20)}` },
    ];
    const updates: Array<Record<string, unknown>> = [];
    const service = new SampleEssayFrameworkService(
      {
        collection(name: string) {
          assert.equal(name, 'writing_questions');
          return {
            find: () => ({ toArray: () => Promise.resolve(questions) }),
            findOne: (filter: { _id: ObjectId }) =>
              Promise.resolve(questions.find((question) => question._id.toString() === filter._id.toString())),
            updateOne: (filter: unknown, update: unknown) => {
              updates.push({ filter, update });
              return Promise.resolve({ matchedCount: 1 });
            },
          };
        },
      } as never,
      testConfig() as never,
      { logUsageAsync: async () => {} } as never,
      ...depStubs(),
    );
    stubModel(service, async (value) => {
      if (JSON.stringify(value.messages).includes('elite athletes')) {
        return JSON.stringify({ sections: overLimitSections });
      }
      return JSON.stringify({ sections: buildTask2Sections() });
    });

    const summary = await service.prewarmFramework('v1', true);

    assert.equal(summary.total, 2);
    assert.equal(summary.generated, 1);
    assert.equal(summary.failed, 1);
    assert.equal(summary.failures.length, 1);
    assert.equal(summary.failures[0]?.id, stuckQuestion._id.toString());
    assert.match(summary.failures[0]?.reason ?? '', /word_over_max/u);
    assert.equal(updates.length, 1);
    assert.match(JSON.stringify(updates[0]?.update), /sampleEssayFrameworks\.v1/u);
  });
});
