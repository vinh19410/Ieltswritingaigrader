import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { SampleEssayService } from './sample-essay.service';

describe('SampleEssayService', () => {
  it('returns cached sample essays for published questions only', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-06-28T00:00:00.000Z');
    const collection = {
      findFilter: undefined as unknown,
      findOne(filter: unknown) {
        this.findFilter = filter;
        return Promise.resolve({
          _id: questionId,
          prompt: 'Discuss both views.',
          status: 'published',
          task: 'task2',
          title: 'Published prompt',
          type: 'discussion',
          sampleEssay: {
            generatedAt,
            sections: [
              { id: 'introduction', content: 'Intro paragraph.' },
              { id: 'body1', content: 'First body paragraph.' },
              { id: 'body2', content: 'Second body paragraph.' },
              { id: 'conclusion', content: 'Conclusion paragraph.' },
            ],
          },
        });
      },
    };
    const service = new SampleEssayService(
      { collection: () => collection } as never,
      { get: () => 'test-value' } as never,
      { logUsage: () => {} } as never,
    );

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    assert.deepEqual(collection.findFilter, {
      _id: questionId,
      status: 'published',
    });
    assert.equal(result?.questionId, questionId.toString());
    assert.equal(result?.generatedAt, generatedAt.toISOString());
    assert.equal(result?.sections[0]?.id, 'introduction');
  });

  it('rejects sample essay responses with extra or duplicate section ids', () => {
    const service = new SampleEssayService(
      { collection: () => ({}) } as never,
      { get: () => 'test-value' } as never,
      { logUsage: () => {} } as never,
    );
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

  it('rejects malformed cached sample essays before returning them', async () => {
    const questionId = new ObjectId();
    const collection = {
      findOne() {
        return Promise.resolve({
          _id: questionId,
          prompt: 'Discuss both views.',
          status: 'published',
          task: 'task2',
          title: 'Published prompt',
          type: 'discussion',
          sampleEssay: {
            generatedAt: new Date('2026-06-28T00:00:00.000Z'),
            sections: [
              { id: 'introduction', content: 'Intro paragraph.' },
              { id: 'body1', content: 'First body paragraph.' },
              { id: 'body2', content: 'Second body paragraph.' },
              { id: 'extra', content: 'Extra paragraph.' },
            ],
          },
        });
      },
    };
    const service = new SampleEssayService(
      { collection: () => collection } as never,
      { get: () => 'test-value' } as never,
      { logUsage: () => {} } as never,
    );

    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /section ids must match/,
    );
  });
});
