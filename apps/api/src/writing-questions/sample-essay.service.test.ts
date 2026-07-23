import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { SampleEssayService } from './sample-essay.service';

describe('SampleEssayService', () => {
  it('returns cached sample essays for published questions only', async () => {
    const questionId = new ObjectId();
    const generatedAt = new Date('2026-06-28T00:00:00.000Z');
    const questionCollection = {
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
    const db = {
      collection(name: string) {
        if (name === 'sample_essay_framework_config') return { findOne: () => Promise.resolve(null) };
        return questionCollection;
      },
    };
    const service = new SampleEssayService(db as never);

    const result = await service.getOrGenerateSampleEssay(questionId.toString());

    assert.deepEqual(questionCollection.findFilter, {
      _id: questionId,
      status: 'published',
    });
    assert.equal(result?.questionId, questionId.toString());
    assert.equal(result?.generatedAt, generatedAt.toISOString());
    assert.equal(result?.sections[0]?.id, 'introduction');
  });

  it('rejects sample essay responses with extra or duplicate section ids', () => {
    const service = new SampleEssayService({ collection: () => ({}) } as never);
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
    const questionCollection = {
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
    const db = {
      collection(name: string) {
        if (name === 'sample_essay_framework_config') return { findOne: () => Promise.resolve(null) };
        return questionCollection;
      },
    };
    const service = new SampleEssayService(db as never);

    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /section ids must match/,
    );
  });

  it('serves only the active staged cache and never generates on public cache miss', async () => {
    const questionId = new ObjectId();
    let writes = 0;
    const db = {
      collection(name: string) {
        if (name === 'sample_essay_framework_config') {
          return { findOne: () => Promise.resolve({ _id: 'active', activeVersion: 'v1' }) };
        }
        return {
          findOne: () => Promise.resolve({
            _id: questionId,
            prompt: 'Discuss both views.',
            status: 'published',
            task: 'task2',
            title: 'Published prompt',
            type: 'discussion',
          }),
          updateOne: () => {
            writes += 1;
            return Promise.resolve({ matchedCount: 1 });
          },
        };
      },
    };
    const service = new SampleEssayService(db as never);

    await assert.rejects(
      () => service.getOrGenerateSampleEssay(questionId.toString()),
      /not available for the active framework/i,
    );
    assert.equal(writes, 0);
  });
});
