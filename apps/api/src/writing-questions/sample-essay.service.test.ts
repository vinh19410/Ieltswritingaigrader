import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import type { SampleEssayFrameworkEntry } from './sample-essay-types';
import { SampleEssayService } from './sample-essay.service';

function validSections() {
  return [
    { id: 'introduction', content: 'Intro paragraph.' },
    { id: 'body1', content: 'First body paragraph.' },
    { id: 'body2', content: 'Second body paragraph.' },
    { id: 'conclusion', content: 'Conclusion paragraph.' },
  ];
}

function task1Sections(overview: string) {
  return [
    { id: 'introduction', content: 'The chart compares spending across four categories.' },
    { id: 'overview', content: overview },
    { id: 'body1', content: 'Housing accounted for thirty-eight percent of expenditure.' },
    { id: 'body2', content: 'Entertainment remained the smallest category throughout.' },
  ];
}

function frameworkMock(behavior: {
  entry?: SampleEssayFrameworkEntry;
  error?: Error;
}) {
  const calls: Array<{ questionId: string; version: string }> = [];
  return {
    calls,
    service: {
      generateOnDemand: async (questionId: string, version: string) => {
        calls.push({ questionId, version });
        if (behavior.error) throw behavior.error;
        return behavior.entry;
      },
    },
  };
}

describe('SampleEssayService', () => {
  it('serves a current framework entry without touching the generator', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-08-14T00:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
      sampleEssayFrameworks: {
        [IELTS_WRITING_FRAMEWORK_VERSION]: {
          sourceHash: 'placeholder',
          generatedAt,
          sections: validSections(),
        },
      },
    };
    question.sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION].sourceHash = createSampleSourceHash(question);
    const mock = frameworkMock({});
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      mock.service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    assert.equal(result?.questionId, questionId.toString());
    assert.equal(result?.generatedAt, generatedAt.toISOString());
    assert.equal(result?.sections[0]?.id, 'introduction');
    assert.equal(mock.calls.length, 0);
  });

  it('lazily generates on first access and serves the generated entry', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-08-14T01:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
    };
    const mock = frameworkMock({
      entry: { sourceHash: 'fresh', generatedAt, sections: validSections() },
    });
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      mock.service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    assert.equal(mock.calls.length, 1);
    assert.deepEqual(mock.calls[0], { questionId: questionId.toString(), version: IELTS_WRITING_FRAMEWORK_VERSION });
    assert.equal(result?.generatedAt, generatedAt.toISOString());
  });

  it('falls back to the legacy essay when lazy generation fails', async () => {
    const questionId = new ObjectId();
    const legacyAt = new Date('2026-06-28T00:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
      sampleEssay: { generatedAt: legacyAt, sections: validSections() },
    };
    const mock = frameworkMock({ error: new Error('provider down') });
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      mock.service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    assert.equal(mock.calls.length, 1);
    assert.equal(result?.generatedAt, legacyAt.toISOString());
  });

  it('rethrows generation failures when no legacy essay exists', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
    };
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      frameworkMock({ error: new Error('provider down') }).service as never,
    );

    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /provider down/u,
    );
  });

  it('regenerates a 3-part Task 2 cache with a matching hash instead of a pre-regen format throw', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-08-14T02:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
      sampleEssayFrameworks: {
        [IELTS_WRITING_FRAMEWORK_VERSION]: {
          sourceHash: 'placeholder',
          generatedAt,
          sections: [
            { id: 'introduction', content: 'Intro paragraph.' },
            { id: 'body1', content: 'First body paragraph.' },
            { id: 'body2', content: 'Second body paragraph.' },
          ],
        },
      },
    };
    question.sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION].sourceHash = createSampleSourceHash(question);
    const mock = frameworkMock({
      entry: { sourceHash: 'fresh', generatedAt, sections: validSections() },
    });
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      mock.service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    // The structurally invalid cache is a miss; generation runs and the
    // regenerated 4-part entry is served.
    assert.equal(mock.calls.length, 1);
    assert.equal(result?.sections.length, 4);
    assert.equal(result?.sections[3]?.id, 'conclusion');
  });

  it('still cache-hits a 4-part essay below the generate-time word floor', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-08-14T03:00:00.000Z');
    // Structurally complete but tiny: would fail the word/sentence floors at
    // generate time, so the read path must NOT re-validate it into a miss.
    const tinySections = [
      { id: 'introduction', content: 'Short intro.' },
      { id: 'body1', content: 'Short body one.' },
      { id: 'body2', content: 'Short body two.' },
      { id: 'conclusion', content: 'Short end.' },
    ];
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
      sampleEssayFrameworks: {
        [IELTS_WRITING_FRAMEWORK_VERSION]: {
          sourceHash: 'placeholder',
          generatedAt,
          sections: tinySections,
        },
      },
    };
    question.sampleEssayFrameworks[IELTS_WRITING_FRAMEWORK_VERSION].sourceHash = createSampleSourceHash(question);
    const mock = frameworkMock({});
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      mock.service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    assert.equal(mock.calls.length, 0);
    assert.equal(result?.generatedAt, generatedAt.toISOString());
    assert.equal(result?.sections.length, 4);
  });

  it('rethrows the generation error when the legacy essay is itself 3-part', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
      sampleEssay: {
        generatedAt: new Date('2026-06-28T00:00:00.000Z'),
        sections: [
          { id: 'introduction', content: 'Intro paragraph.' },
          { id: 'body1', content: 'First body paragraph.' },
          { id: 'body2', content: 'Second body paragraph.' },
        ],
      },
    };
    const mock = frameworkMock({ error: new Error('provider down') });
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      mock.service as never,
    );

    // The 3-part legacy essay must not mask the provider failure behind a
    // format error — the generation error is the honest reason.
    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /provider down/u,
    );
  });

  it('returns null for unpublished questions', async () => {
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(null) }) } as never,
      frameworkMock({}).service as never,
    );

    assert.equal(await service.getOrGenerateSampleEssay(new ObjectId().toString()), null);
  });

  it('does not serve a Task 1 legacy overview that still names figures when generation fails', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      prompt: 'Summarise the chart.',
      status: 'published',
      task: 'task1' as const,
      title: 'Concerts',
      type: 'bar chart',
      sampleEssay: {
        generatedAt: new Date('2026-06-28T00:00:00.000Z'),
        sections: task1Sections('Overall, concerts took around 54% of attendance. Festivals stayed smaller.'),
      },
    };
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      frameworkMock({ error: new Error('provider down') }).service as never,
    );

    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /provider down/u,
    );
  });

  it('does not serve an older Task 1 framework overview that still names figures', async () => {
    const questionId = new ObjectId();
    const question = {
      _id: questionId,
      prompt: 'Summarise the chart.',
      status: 'published',
      task: 'task1' as const,
      title: 'Concerts',
      type: 'bar chart',
      sampleEssayFrameworks: {
        '2026-08-15-v1': {
          sourceHash: 'old',
          generatedAt: new Date('2026-08-15T00:00:00.000Z'),
          sections: task1Sections('Overall, concerts took just over 20 of the share. Opera stayed last.'),
        },
      },
    };
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      frameworkMock({ error: new Error('provider down') }).service as never,
    );

    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /provider down/u,
    );
  });

  it('serves a clean Task 1 legacy essay when generation fails and no older framework exists', async () => {
    const questionId = new ObjectId();
    const legacyAt = new Date('2026-06-28T00:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Summarise the chart.',
      status: 'published',
      task: 'task1' as const,
      title: 'Concerts',
      type: 'bar chart',
      sampleEssay: {
        generatedAt: legacyAt,
        sections: task1Sections('Overall, concerts remained the largest category. Festivals stayed far smaller.'),
      },
    };
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      frameworkMock({ error: new Error('provider down') }).service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());
    assert.equal(result?.generatedAt, legacyAt.toISOString());
    assert.match(result?.sections.find((section) => section.id === 'overview')?.content ?? '', /largest category/u);
  });

  it('prefers a clean older Task 1 framework entry over a dirty legacy essay', async () => {
    const questionId = new ObjectId();
    const cleanAt = new Date('2026-08-14T00:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Summarise the chart.',
      status: 'published',
      task: 'task1' as const,
      title: 'Concerts',
      type: 'bar chart',
      sampleEssay: {
        generatedAt: new Date('2026-06-28T00:00:00.000Z'),
        sections: task1Sections('Overall, concerts took around 54% of attendance. Festivals stayed smaller.'),
      },
      sampleEssayFrameworks: {
        '2026-08-15-v1': {
          sourceHash: 'old',
          generatedAt: cleanAt,
          sections: task1Sections('Overall, concerts remained the largest category. Festivals stayed far smaller.'),
        },
      },
    };
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      frameworkMock({ error: new Error('provider down') }).service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());
    assert.equal(result?.generatedAt, cleanAt.toISOString());
    assert.match(result?.sections.find((section) => section.id === 'overview')?.content ?? '', /largest category/u);
  });

  it('still serves a Task 2 legacy essay when generation fails', async () => {
    const questionId = new ObjectId();
    const legacyAt = new Date('2026-06-28T00:00:00.000Z');
    const question = {
      _id: questionId,
      prompt: 'Discuss both views.',
      status: 'published',
      task: 'task2' as const,
      title: 'Published prompt',
      type: 'discussion',
      sampleEssay: { generatedAt: legacyAt, sections: validSections() },
    };
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(question) }) } as never,
      frameworkMock({ error: new Error('provider down') }).service as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());
    assert.equal(result?.generatedAt, legacyAt.toISOString());
  });

  it('rejects sample essay responses with extra or duplicate section ids', () => {
    const service = new SampleEssayService({ collection: () => ({}) } as never, {} as never);
    const normalizeSections = (
      service as unknown as {
        normalizeSections(task: string, sections: Array<{ id: string; content: string }>): unknown;
      }
    ).normalizeSections.bind(service);

    assert.throws(
      () =>
        normalizeSections('task2', [
          { id: 'introduction', content: 'Intro.' },
          { id: 'body1', content: 'Body.' },
          { id: 'body1', content: 'Duplicate body.' },
          { id: 'conclusion', content: 'Conclusion.' },
          { id: 'extra', content: 'Extra.' },
        ]),
      /section ids must match/,
    );
  });
});
