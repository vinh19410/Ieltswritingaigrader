import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WritingQuestionsService } from './writing-questions.service';

describe('WritingQuestionsService', () => {
  it('only reads published writing questions for the public list', async () => {
    const collection = createCollectionStub();
    const service = new WritingQuestionsService({
      collection: () => collection,
    } as never);

    const result = await service.findQuestions({
      limit: 12,
      offset: 3,
      task: 'task2',
      type: 'discussion',
    });

    assert.deepEqual(collection.findFilter, {
      status: 'published',
      task: 'task2',
      type: 'discussion',
    });
    assert.deepEqual(collection.countFilter, {
      status: 'published',
      task: 'task2',
      type: 'discussion',
    });
    assert.equal(collection.skipValue, 3);
    assert.equal(collection.limitValue, 12);
    assert.deepEqual(collection.sortValue, { createdAt: -1, _id: -1 });
    assert.equal(result.total, 1);
    assert.equal(result.items[0]?.title, 'Published prompt');
  });
});

function createCollectionStub() {
  return {
    countFilter: undefined as unknown,
    findFilter: undefined as unknown,
    sortValue: undefined as unknown,
    limitValue: undefined as unknown,
    skipValue: undefined as unknown,
    countDocuments(filter: unknown) {
      this.countFilter = filter;
      return Promise.resolve(1);
    },
    find(filter: unknown) {
      this.findFilter = filter;
      return {
        sort: (spec: unknown) => {
          this.sortValue = spec;
          return {
            skip: (offset: number) => {
              this.skipValue = offset;
              return {
                limit: (limit: number) => {
                  this.limitValue = limit;
                  return {
                    toArray: () =>
                      Promise.resolve([
                        {
                          _id: 'question-1',
                          prompt: 'Discuss both views.',
                          status: 'published',
                          tags: ['public'],
                          task: 'task2',
                          title: 'Published prompt',
                          type: 'discussion',
                        },
                      ]),
                  };
                },
              };
            },
          };
        },
      };
    },
  };
}
