import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { WritingGuideService } from './writing-guide.service';

describe('WritingGuideService', () => {
  it('only loads guides for published questions', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-05-28T00:00:00.000Z');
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
          writingGuide: {
            generatedAt,
            sections: [{ title: 'Plan', content: 'Analyze both sides.' }],
          },
        });
      },
    };
    const service = new WritingGuideService(
      { collection: () => collection } as never,
      { get: () => 'test-value' } as never,
      { logUsage: () => {} } as never,
    );

    const result = await service.getOrGenerateGuide(questionId.toString());

    assert.deepEqual(collection.findFilter, {
      _id: questionId,
      status: 'published',
    });
    assert.equal(result?.questionId, questionId.toString());
    assert.equal(result?.generatedAt, generatedAt.toISOString());
  });
});
