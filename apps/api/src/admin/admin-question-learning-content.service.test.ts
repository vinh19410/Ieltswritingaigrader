import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { ObjectId } from 'mongodb';
import {
  GUIDE_SCHEMA_VERSION,
  type CollocationGroup,
  type GuideSection,
  type SampleEssaySection,
} from '@writebuddy/contracts';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { AdminModule } from './admin.module';
import {
  AdminQuestionLearningContentService,
  type AdminLearningContentQuestion,
} from './admin-question-learning-content.service';
import {
  COLLOCATION_PROMPT_VERSION,
  CollocationService,
} from '../writing-questions/collocation.service';
import { WritingQuestionsModule } from '../writing-questions/writing-questions.module';

interface FakeDoc {
  _id: ObjectId;
  [key: string]: unknown;
}

/** Exactly `words` tokens: label + (words-1) filler + trailing period on the last token. */
function sentence(label: string, words: number): string {
  return [label, ...Array.from({ length: words - 1 }, () => 'detail')].join(' ') + '.';
}

function buildTask2GuideSections(withLegacyChips = false): GuideSection[] {
  const chips = withLegacyChips
    ? [{ phrase: 'legacy chip', meaning: 'cũ' }]
    : [];
  return [
    { kind: 'intro', paraphraseHint: 'Giới thiệu', thesisHint: 'Luận điểm' },
    {
      kind: 'body',
      title: 'Body 1',
      topicSentence: 'Cơ sở tinh hoa tạo uy tín.',
      ideas: [{ idea: 'i', explain: 'e', example: 'x', effect: 'f' }],
      collocations: chips,
    },
    {
      kind: 'body',
      title: 'Body 2',
      topicSentence: 'Cơ sở cộng đồng quan trọng hơn.',
      ideas: [{ idea: 'i', explain: 'e', example: 'x', effect: 'f' }],
      collocations: [],
    },
    { kind: 'conclusion', summary: 'Tóm tắt', restate: 'Khẳng định lại' },
    { kind: 'paraphrasing', chains: [['funding rises', 'programmes expand']] },
  ];
}

const COLLOCATION_GROUPS: CollocationGroup[] = [
  {
    category: 'Chính sách',
    items: [{ phrase: 'allocate public funding', meaning: 'phân bổ ngân sách' }],
  },
];

/** 290 words: intro 2 sentences, bodies 4 sentences each — passes the 250 floor. */
function buildValidTask2Sections(): SampleEssaySection[] {
  return [
    { id: 'introduction', content: `${sentence('Intro-a', 15)} ${sentence('Intro-b', 15)}` },
    { id: 'body1', content: Array.from({ length: 4 }, (_, i) => sentence(`Body-one-${i}`, 30)).join(' ') },
    { id: 'body2', content: Array.from({ length: 4 }, (_, i) => sentence(`Body-two-${i}`, 30)).join(' ') },
    { id: 'conclusion', content: sentence('Conclusion', 20) },
  ];
}

/** 249 words — one below the Task 2 floor, used to prove the 400 path. */
function buildUnderFloorTask2Sections(): SampleEssaySection[] {
  return [
    { id: 'introduction', content: `${sentence('Intro-a', 15)} ${sentence('Intro-b', 15)}` },
    { id: 'body1', content: Array.from({ length: 4 }, (_, i) => sentence(`Body-one-${i}`, 24)).join(' ') },
    { id: 'body2', content: Array.from({ length: 4 }, (_, i) => sentence(`Body-two-${i}`, 24)).join(' ') },
    { id: 'conclusion', content: sentence('Conclusion', 27) },
  ];
}

/** Same essay with edited body text — passes the floor, differs from the stored copy. */
function buildEditedTask2Sections(): SampleEssaySection[] {
  return buildValidTask2Sections().map((section) =>
    section.id === 'body1' ? { ...section, content: `Edited opener. ${section.content}` } : section,
  );
}

/** Well below the floor but structurally normalizable — the re-anchor fixture. */
function buildShortTask2Sections(): SampleEssaySection[] {
  return [
    { id: 'introduction', content: 'Intro hai câu ngắn.' },
    { id: 'body1', content: 'Body một ngắn.' },
    { id: 'body2', content: 'Body hai ngắn.' },
    { id: 'conclusion', content: 'Kết luận ngắn.' },
  ];
}

function seedQuestion(overrides: Record<string, unknown> = {}): FakeDoc {
  const doc: FakeDoc = {
    _id: new ObjectId(),
    task: 'task2',
    type: 'discussion',
    title: 'Question',
    prompt: 'Discuss both views about sports funding.',
    tags: [],
    status: 'published',
    contentHash: 'hash',
    createdAt: new Date('2026-08-01T00:00:00Z'),
    updatedAt: new Date('2026-08-01T00:00:00Z'),
  };
  return { ...doc, ...overrides };
}

/**
 * Fake collection supporting the exact surface this service uses:
 * findOne({_id}) and findOneAndUpdate with a $set whose keys may be dotted
 * paths (the framework entry writes address nested fields).
 */
function createFakeDb(seed: FakeDoc[] = []) {
  const docs = seed.map((doc) => ({ ...doc }));
  const calls = { findOne: 0, findOneAndUpdate: 0 };

  function applyDottedSet(target: Record<string, unknown>, setPatch: Record<string, unknown>) {
    for (const [path, value] of Object.entries(setPatch)) {
      const parts = path.split('.');
      let node = target;
      for (const part of parts.slice(0, -1)) {
        if (typeof node[part] !== 'object' || node[part] === null) node[part] = {};
        node = node[part] as Record<string, unknown>;
      }
      node[parts[parts.length - 1] as string] = value;
    }
  }

  const collection = {
    async findOne(filter: Record<string, unknown>) {
      calls.findOne += 1;
      const id = filter._id as ObjectId;
      const found = docs.find((doc) => doc._id instanceof ObjectId && doc._id.equals(id));
      return found ? { ...found } : null;
    },
    async findOneAndUpdate(
      filter: Record<string, unknown>,
      update: { $set: Record<string, unknown> },
    ) {
      calls.findOneAndUpdate += 1;
      const id = filter._id as ObjectId;
      const target = docs.find((doc) => doc._id instanceof ObjectId && doc._id.equals(id));
      if (!target) return null;
      applyDottedSet(target, update.$set);
      return { ...target };
    },
  };

  return {
    docs,
    calls,
    collection(name: string) {
      assert.equal(name, 'writing_questions');
      return collection;
    },
  };
}

function makeService(seed: FakeDoc[] = []) {
  const db = createFakeDb(seed);
  return {
    db,
    service: new AdminQuestionLearningContentService(db as never),
    doc: db.docs[0] as unknown as AdminLearningContentQuestion,
  };
}

/** Doc whose framework entry hash matches its own sources (fresh essay). */
function seedWithFreshFrameworkEntry(overrides: Record<string, unknown> = {}): FakeDoc {
  const doc = seedQuestion({
    writingGuide: {
      sections: buildTask2GuideSections(),
      generatedAt: new Date('2026-08-10T00:00:00Z'),
      version: GUIDE_SCHEMA_VERSION,
    },
    collocationSuggestions: {
      groups: COLLOCATION_GROUPS,
      generatedAt: new Date('2026-08-10T00:00:00Z'),
      version: COLLOCATION_PROMPT_VERSION,
    },
    ...overrides,
  });
  const entry = {
    sourceHash: 'filled-below',
    sections: buildValidTask2Sections(),
    generatedAt: new Date('2026-08-12T00:00:00Z'),
  };
  doc.sampleEssayFrameworks = { [IELTS_WRITING_FRAMEWORK_VERSION]: entry };
  entry.sourceHash = createSampleSourceHash(doc as unknown as AdminLearningContentQuestion);
  return doc;
}

describe('AdminQuestionLearningContentService wiring', () => {
  it('depends on nothing but the database handle (no AI, no injected generators)', () => {
    // Constructor arity is the cheap structural guard: any added injectable
    // dependency (OpenAI client, getOrGenerate* service) breaks this test.
    assert.equal(AdminQuestionLearningContentService.length, 1);
  });

  it('imports WritingQuestionsModule once and never re-provides its AI services', () => {
    const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AdminModule) as unknown[];
    assert.equal(
      providers.includes(CollocationService),
      false,
      'AdminModule must not re-provide CollocationService',
    );
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AdminModule) as unknown[];
    assert.equal(
      imports.includes(WritingQuestionsModule),
      true,
      'AdminModule must import WritingQuestionsModule for generate POSTs',
    );
  });
});

describe('AdminQuestionLearningContentService.getWritingGuide', () => {
  function seedGuideDoc(cache: unknown): FakeDoc {
    return seedQuestion({ writingGuide: cache });
  }

  it('returns a current guide when the version stamp and parse both hold', async () => {
    const { service, doc } = makeService([
      seedGuideDoc({
        sections: buildTask2GuideSections(),
        generatedAt: new Date('2026-08-10T00:00:00Z'),
        version: GUIDE_SCHEMA_VERSION,
      }),
    ]);

    const result = await service.getWritingGuide(String(doc._id));

    assert.equal(result.validity, 'current');
    assert.equal(result.version, GUIDE_SCHEMA_VERSION);
    assert.equal(result.generatedAt, '2026-08-10T00:00:00.000Z');
    assert.equal('cascade' in result, false);
  });

  it('returns a parseable outdated guide as stale, not 404', async () => {
    const { service, doc } = makeService([
      seedGuideDoc({
        sections: buildTask2GuideSections(),
        generatedAt: new Date('2026-08-01T00:00:00Z'),
        version: '2026-08-01-v1',
      }),
    ]);

    const result = await service.getWritingGuide(String(doc._id));

    assert.equal(result.validity, 'stale');
  });

  it('404s an unparseable cached guide', async () => {
    const { service, doc } = makeService([
      seedGuideDoc({ sections: [{ kind: 'intro' }], generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION }),
    ]);

    await assert.rejects(
      () => service.getWritingGuide(String(doc._id)),
      NotFoundException,
    );
  });

  it('404s when no guide is cached and for invalid/missing ids', async () => {
    const { service, doc } = makeService([seedQuestion()]);
    const missing = new ObjectId();

    await assert.rejects(() => service.getWritingGuide(String(doc._id)), NotFoundException);
    await assert.rejects(() => service.getWritingGuide('not-an-object-id'), NotFoundException);
    await assert.rejects(() => service.getWritingGuide(missing.toHexString()), NotFoundException);
  });

  it('reads an archived question like a draft or published one', async () => {
    const { service, doc } = makeService([
      seedGuideDoc({
        sections: buildTask2GuideSections(),
        generatedAt: new Date(),
        version: GUIDE_SCHEMA_VERSION,
      }),
    ]);
    (doc as unknown as FakeDoc).status = 'archived';

    const result = await service.getWritingGuide(String(doc._id));
    assert.equal(result.validity, 'current');
  });
});

describe('AdminQuestionLearningContentService.getCollocations', () => {
  it('returns current and stale caches by version stamp', async () => {
    const fresh = makeService([
      seedQuestion({
        collocationSuggestions: { groups: COLLOCATION_GROUPS, generatedAt: new Date(), version: COLLOCATION_PROMPT_VERSION },
      }),
    ]);
    assert.equal((await fresh.service.getCollocations(String(fresh.doc._id))).validity, 'current');

    const stale = makeService([
      seedQuestion({
        collocationSuggestions: { groups: COLLOCATION_GROUPS, generatedAt: new Date(), version: '2026-08-01-v1' },
      }),
    ]);
    assert.equal((await stale.service.getCollocations(String(stale.doc._id))).validity, 'stale');
  });

  it('404s unparseable or absent caches', async () => {
    const broken = makeService([
      seedQuestion({ collocationSuggestions: { groups: { broken: true }, generatedAt: new Date(), version: COLLOCATION_PROMPT_VERSION } }),
    ]);
    await assert.rejects(() => broken.service.getCollocations(String(broken.doc._id)), NotFoundException);

    const absent = makeService([seedQuestion()]);
    await assert.rejects(() => absent.service.getCollocations(String(absent.doc._id)), NotFoundException);
  });
});

describe('AdminQuestionLearningContentService.getSampleEssay', () => {
  it('returns a current framework entry without leaking its hash', async () => {
    const { service, doc } = makeService([seedWithFreshFrameworkEntry()]);

    const result = await service.getSampleEssay(String(doc._id));

    assert.equal(result.validity, 'current');
    assert.equal(result.source, 'framework');
    assert.equal('sourceHash' in result, false);
  });

  it('returns a hash-mismatched but parseable entry as stale (200, not 404)', async () => {
    const doc = seedWithFreshFrameworkEntry();
    // Sources moved after the essay was written: the stored hash no longer fits.
    doc.prompt = 'A rewritten prompt invalidates the anchor.';
    const { service } = makeService([doc]);

    const result = await service.getSampleEssay(String(doc._id));

    assert.equal(result.validity, 'stale');
    assert.equal(result.source, 'framework');
  });

  it('serves a normalizable legacy essay as validity legacy', async () => {
    const { service, doc } = makeService([
      seedQuestion({
        sampleEssay: { sections: buildShortTask2Sections(), generatedAt: new Date('2026-07-01T00:00:00Z') },
      }),
    ]);

    const result = await service.getSampleEssay(String(doc._id));

    assert.equal(result.validity, 'legacy');
    assert.equal(result.source, 'legacy');
    assert.equal(result.generatedAt, '2026-07-01T00:00:00.000Z');
  });

  it('falls back to legacy when the framework entry does not normalize', async () => {
    const doc = seedQuestion({
      sampleEssay: { sections: buildShortTask2Sections(), generatedAt: new Date() },
      sampleEssayFrameworks: {
        [IELTS_WRITING_FRAMEWORK_VERSION]: {
          sourceHash: 'irrelevant',
          // Task 2 requires a conclusion; this entry cannot normalize.
          sections: [
            { id: 'introduction', content: 'a' },
            { id: 'body1', content: 'b' },
            { id: 'body2', content: 'c' },
          ] as SampleEssaySection[],
          generatedAt: new Date(),
        },
      },
    });
    const { service } = makeService([doc]);

    const result = await service.getSampleEssay(String(doc._id));
    assert.equal(result.source, 'legacy');
  });

  it('404s when nothing essay-shaped is parseable', async () => {
    const absent = makeService([seedQuestion()]);
    await assert.rejects(() => absent.service.getSampleEssay(String(absent.doc._id)), NotFoundException);

    const garbage = makeService([
      seedQuestion({ sampleEssay: { sections: [{ id: 'nonsense', content: '' }], generatedAt: new Date() } }),
    ]);
    await assert.rejects(() => garbage.service.getSampleEssay(String(garbage.doc._id)), NotFoundException);
  });
});

describe('AdminQuestionLearningContentService.updateWritingGuide', () => {
  function guidePatchSections() {
    return buildTask2GuideSections().map((section) =>
      section.kind === 'body' ? { ...section, topicSentence: `${section.topicSentence} (đã sửa)` } : section,
    );
  }

  it('stamps a new generatedAt, leaves the essay untouched, and cascades for published', async () => {
    const doc = seedWithFreshFrameworkEntry();
    const essayHashBefore = (doc.sampleEssayFrameworks as Record<string, { sourceHash: string }>)[
      IELTS_WRITING_FRAMEWORK_VERSION
    ].sourceHash;
    const guideBefore = doc.writingGuide as { generatedAt: Date };
    const { service, db } = makeService([doc]);

    const result = await service.updateWritingGuide(String(doc._id), {
      sections: guidePatchSections(),
    });

    assert.equal(result.validity, 'current');
    assert.equal(result.version, GUIDE_SCHEMA_VERSION);
    assert.notEqual(result.generatedAt, guideBefore.generatedAt.toISOString());
    assert.deepEqual(result.cascade, { sampleEssayStale: true, publicWillLazyRegenerate: true });

    const storedEntry = (db.docs[0].sampleEssayFrameworks as Record<string, { sourceHash: string }>)[
      IELTS_WRITING_FRAMEWORK_VERSION
    ];
    assert.equal(storedEntry.sourceHash, essayHashBefore, 'guide edit must not restamp the essay hash');
  });

  it('flags lazy regeneration only for published questions', async () => {
    const doc = seedWithFreshFrameworkEntry({ status: 'draft' });
    const { service } = makeService([doc]);

    const result = await service.updateWritingGuide(String(doc._id), {
      sections: guidePatchSections(),
    });

    assert.deepEqual(result.cascade, { sampleEssayStale: true, publicWillLazyRegenerate: false });
  });

  it('skips the write entirely on a no-op so generatedAt stays put', async () => {
    // Stored sections carry legacy chips; the echoed PATCH body carries them
    // too. Both sides strip through the same parser → canonical equality.
    const storedSections = buildTask2GuideSections(true);
    const doc = seedQuestion({
      writingGuide: {
        sections: storedSections,
        generatedAt: new Date('2026-08-10T00:00:00Z'),
        version: GUIDE_SCHEMA_VERSION,
      },
    });
    const { service, db } = makeService([doc]);

    const result = await service.updateWritingGuide(String(doc._id), {
      sections: buildTask2GuideSections(true),
    });

    assert.equal(result.generatedAt, '2026-08-10T00:00:00.000Z');
    assert.equal(db.calls.findOneAndUpdate, 0, 'a canonical no-op must not touch the doc');
    assert.deepEqual(
      (db.docs[0].writingGuide as { sections: GuideSection[] }).sections,
      storedSections,
    );
  });

  it('returns a current English cache on GET without language-checking the stored bytes', async () => {
    const englishSections: GuideSection[] = [
      { kind: 'intro', paraphraseHint: 'Paraphrase the prompt in one academic sentence.', thesisHint: 'State a clear position in one sentence.' },
      {
        kind: 'body',
        title: 'Body 1',
        topicSentence: 'Elite facilities drive prestige in global rankings.',
        ideas: [{ idea: 'Prestige attracts talent', explain: 'Students choose famous campuses', example: 'Ivy League funding', effect: 'Rankings rise further' }],
        collocations: [],
      },
      {
        kind: 'body',
        title: 'Body 2',
        topicSentence: 'Community facilities matter more for most learners.',
        ideas: [{ idea: 'Access beats prestige', explain: 'Local gyms serve more people', example: 'Municipal libraries', effect: 'Equity improves' }],
        collocations: [],
      },
      { kind: 'conclusion', summary: 'Sum up both sides without new ideas.', restate: 'Reaffirm the chosen position clearly.' },
      { kind: 'paraphrasing', chains: [['funding rises', 'programmes expand']] },
    ]
    const { service, doc } = makeService([
      seedQuestion({
        writingGuide: { sections: englishSections, generatedAt: new Date('2026-08-18T04:46:33.198Z'), version: GUIDE_SCHEMA_VERSION },
      }),
    ])

    const result = await service.getWritingGuide(String(doc._id))
    assert.equal(result.validity, 'current')
    assert.equal(result.version, GUIDE_SCHEMA_VERSION)
  })

  it('rejects a fully English PATCH with not_vietnamese and persists nothing', async () => {
    const doc = seedQuestion({
      writingGuide: { sections: buildTask2GuideSections(), generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
    })
    const { service, db } = makeService([doc])
    const englishPatch: GuideSection[] = [
      { kind: 'intro', paraphraseHint: 'Paraphrase the prompt in one academic sentence.', thesisHint: 'State a clear position in one sentence.' },
      {
        kind: 'body',
        title: 'Body 1',
        topicSentence: 'Elite facilities drive prestige in global rankings.',
        ideas: [{ idea: 'Prestige attracts talent', explain: 'Students choose famous campuses', example: 'Ivy League funding', effect: 'Rankings rise further' }],
        collocations: [],
      },
      {
        kind: 'body',
        title: 'Body 2',
        topicSentence: 'Community facilities matter more for most learners.',
        ideas: [{ idea: 'Access beats prestige', explain: 'Local gyms serve more people', example: 'Municipal libraries', effect: 'Equity improves' }],
        collocations: [],
      },
      { kind: 'conclusion', summary: 'Sum up both sides without new ideas.', restate: 'Reaffirm the chosen position clearly.' },
      { kind: 'paraphrasing', chains: [['funding rises', 'programmes expand']] },
    ]

    await assert.rejects(
      () => service.updateWritingGuide(String(doc._id), { sections: englishPatch }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException)
        const response = err.getResponse() as { message: string; issues: string[] }
        assert.equal(response.message, 'Invalid body')
        assert.deepEqual(response.issues, ['not_vietnamese'])
        return true
      },
    )
    assert.equal(db.calls.findOneAndUpdate, 0)
  })

  it('rejects a foreign-script guide with its parser issues and persists nothing', async () => {
    const doc = seedQuestion({
      writingGuide: { sections: buildTask2GuideSections(), generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
    });
    const { service, db } = makeService([doc]);
    const leaking = buildTask2GuideSections().map((section) =>
      section.kind === 'conclusion' ? { ...section, summary: 'Hebrew leak שלום' } : section,
    );

    await assert.rejects(
      () => service.updateWritingGuide(String(doc._id), { sections: leaking }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const response = err.getResponse() as { issues: string[] };
        assert.deepEqual(response.issues, ['non_vi_script']);
        return true;
      },
    );
    assert.equal(db.calls.findOneAndUpdate, 0);
  });

  it('404s when no guide cache exists to edit', async () => {
    const doc = seedQuestion();
    const { service } = makeService([doc]);

    await assert.rejects(
      () => service.updateWritingGuide(String(doc._id), { sections: buildTask2GuideSections() }),
      NotFoundException,
    );
  });
});

describe('AdminQuestionLearningContentService.updateCollocations', () => {
  function colloPatchGroups(): CollocationGroup[] {
    return [{ category: 'Chính sách', items: [{ phrase: 'impose strict regulations', meaning: 'áp quy định' }] }];
  }

  it('writes parsed groups with the current prompt version and cascades', async () => {
    const doc = seedWithFreshFrameworkEntry({
      collocationSuggestions: { groups: COLLOCATION_GROUPS, generatedAt: new Date('2026-08-09T00:00:00Z'), version: '2026-08-01-v1' },
    });
    const { service, db } = makeService([doc]);

    const result = await service.updateCollocations(String(doc._id), { groups: colloPatchGroups() });

    assert.equal(result.validity, 'current');
    assert.deepEqual(result.cascade, { sampleEssayStale: true, publicWillLazyRegenerate: true });
    const stored = db.docs[0].collocationSuggestions as { version: string; groups: CollocationGroup[] };
    assert.equal(stored.version, COLLOCATION_PROMPT_VERSION);
    assert.deepEqual(stored.groups, colloPatchGroups());
  });

  it('rejects structurally invalid groups with 400', async () => {
    const doc = seedQuestion({
      collocationSuggestions: { groups: COLLOCATION_GROUPS, generatedAt: new Date(), version: COLLOCATION_PROMPT_VERSION },
    });
    const { service, db } = makeService([doc]);

    await assert.rejects(
      () => service.updateCollocations(String(doc._id), { groups: [{ category: 'Trống', items: [] }] }),
      BadRequestException,
    );
    assert.equal(db.calls.findOneAndUpdate, 0);
  });

  it('skips the write on a no-op', async () => {
    const doc = seedQuestion({
      collocationSuggestions: { groups: COLLOCATION_GROUPS, generatedAt: new Date('2026-08-09T00:00:00Z'), version: COLLOCATION_PROMPT_VERSION },
    });
    const { service, db } = makeService([doc]);

    const result = await service.updateCollocations(String(doc._id), { groups: COLLOCATION_GROUPS });

    assert.equal(result.generatedAt, '2026-08-09T00:00:00.000Z');
    assert.equal(db.calls.findOneAndUpdate, 0);
  });
});

describe('AdminQuestionLearningContentService.updateSampleEssay', () => {
  function seedWithStaleFrameworkEntry(): FakeDoc {
    const doc = seedWithFreshFrameworkEntry();
    const entry = (doc.sampleEssayFrameworks as Record<string, { sourceHash: string }>)[
      IELTS_WRITING_FRAMEWORK_VERSION
    ];
    entry.sourceHash = 'stale-anchor-hash';
    return doc;
  }

  it('rewrites the entry, restamps the hash from current sources, never touches legacy', async () => {
    const doc = seedWithStaleFrameworkEntry();
    doc.sampleEssay = { sections: buildShortTask2Sections(), generatedAt: new Date('2026-07-01T00:00:00Z') };
    const { service, db } = makeService([doc]);
    const newSections = buildEditedTask2Sections();

    const result = await service.updateSampleEssay(String(doc._id), { sections: newSections });

    assert.equal(result.validity, 'current');
    assert.equal(result.source, 'framework');
    assert.equal('sourceHash' in result, false);

    const stored = (db.docs[0].sampleEssayFrameworks as Record<string, { sourceHash: string; sections: SampleEssaySection[] }>)[
      IELTS_WRITING_FRAMEWORK_VERSION
    ];
    assert.equal(stored.sourceHash, createSampleSourceHash(doc as unknown as AdminLearningContentQuestion));
    assert.deepEqual(stored.sections, newSections);
    assert.deepEqual(
      db.docs[0].sampleEssay,
      { sections: buildShortTask2Sections(), generatedAt: new Date('2026-07-01T00:00:00Z') },
      'the legacy essay must stay byte-identical',
    );
  });

  it('rejects a content edit one word under the Task 2 floor', async () => {
    const doc = seedWithStaleFrameworkEntry();
    const { service, db } = makeService([doc]);

    await assert.rejects(
      () => service.updateSampleEssay(String(doc._id), { sections: buildUnderFloorTask2Sections() }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        const response = err.getResponse() as { issues: string[] };
        assert.ok(response.issues.includes('word_under_min'));
        return true;
      },
    );
    assert.equal(db.calls.findOneAndUpdate, 0);
  });

  it('re-anchors identical content without re-running the word floors', async () => {
    // Stored essay is far below the floor but structurally normalizable, and
    // its hash is stale. Saving it unchanged must only restamp the hash.
    const doc = seedQuestion({
      writingGuide: { sections: buildTask2GuideSections(), generatedAt: new Date(), version: GUIDE_SCHEMA_VERSION },
    });
    const originalGeneratedAt = new Date('2026-08-12T00:00:00Z');
    doc.sampleEssayFrameworks = {
      [IELTS_WRITING_FRAMEWORK_VERSION]: {
        sourceHash: 'stale-anchor-hash',
        sections: buildShortTask2Sections(),
        generatedAt: originalGeneratedAt,
      },
    };
    const { service, db } = makeService([doc]);

    const result = await service.updateSampleEssay(String(doc._id), {
      sections: buildShortTask2Sections(),
    });

    assert.equal(result.generatedAt, originalGeneratedAt.toISOString());
    const stored = (db.docs[0].sampleEssayFrameworks as Record<string, { sourceHash: string; sections: SampleEssaySection[]; generatedAt: Date }>)[
      IELTS_WRITING_FRAMEWORK_VERSION
    ];
    assert.equal(stored.sourceHash, createSampleSourceHash(doc as unknown as AdminLearningContentQuestion));
    assert.deepEqual(stored.sections, buildShortTask2Sections());
    assert.equal(stored.generatedAt.getTime(), originalGeneratedAt.getTime());
  });

  it('treats identical content with a matching hash as a full no-op', async () => {
    const doc = seedWithFreshFrameworkEntry();
    const entry = (doc.sampleEssayFrameworks as Record<string, { sections: SampleEssaySection[] }>)[
      IELTS_WRITING_FRAMEWORK_VERSION
    ];
    const { service, db } = makeService([doc]);

    const result = await service.updateSampleEssay(String(doc._id), { sections: entry.sections });

    assert.equal(db.calls.findOneAndUpdate, 0);
    assert.equal(result.validity, 'current');
    assert.equal(result.generatedAt, '2026-08-12T00:00:00.000Z');
  });

  it('404s a legacy-only question (no framework entry to write)', async () => {
    const doc = seedQuestion({
      sampleEssay: { sections: buildShortTask2Sections(), generatedAt: new Date() },
    });
    const { service, db } = makeService([doc]);

    await assert.rejects(
      () => service.updateSampleEssay(String(doc._id), { sections: buildShortTask2Sections() }),
      NotFoundException,
    );
    assert.equal(db.calls.findOneAndUpdate, 0);
  });

  it('rejects sections whose ids do not match the task', async () => {
    const doc = seedWithStaleFrameworkEntry();
    const { service } = makeService([doc]);

    await assert.rejects(
      () =>
        service.updateSampleEssay(String(doc._id), {
          sections: [{ id: 'wrong-id', content: 'text' }],
        }),
      BadRequestException,
    );
  });
});
