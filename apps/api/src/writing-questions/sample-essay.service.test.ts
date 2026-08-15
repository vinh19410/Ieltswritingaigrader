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

  it('returns null for unpublished questions', async () => {
    const service = new SampleEssayService(
      { collection: () => ({ findOne: () => Promise.resolve(null) }) } as never,
      frameworkMock({}).service as never,
    );

    assert.equal(await service.getOrGenerateSampleEssay(new ObjectId().toString()), null);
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
