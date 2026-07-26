import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { ObjectId } from 'mongodb';
import {
  getSubmissionForUser,
  listSubmissionsForUser,
} from './submission-query-helpers';

function makeDb(opts: {
  essays?: Array<Record<string, unknown>>;
  grades?: Array<Record<string, unknown>>;
}) {
  const essays = opts.essays ?? [];
  const grades = opts.grades ?? [];

  function matchesFilter(essay: Record<string, unknown>, filter: Record<string, unknown>) {
    return Object.entries(filter).every(([key, value]) => essay[key] === value);
  }

  return {
    collection(name: string) {
      if (name === 'essays') {
        return {
          aggregate(pipeline: Array<Record<string, unknown>>) {
            const match = (pipeline.find((s) => s.$match)?.$match ?? {}) as Record<
              string,
              unknown
            >;
            const matched = essays.filter((e) => matchesFilter(e, match));
            return {
              async toArray() {
                return matched.map((e) => ({
                  id: String(e._id),
                  questionId: e.questionId,
                  questionSnippet: String(e.question).slice(0, 100),
                  task: e.task,
                  type: e.type,
                  overallBand: 0,
                  taskResponse: 0,
                  coherenceCohesion: 0,
                  lexicalResource: 0,
                  grammaticalRange: 0,
                  wordCount: e.wordCount,
                  submittedAt: (e.submittedAt as Date).toISOString(),
                }));
              },
            };
          },
          async countDocuments(filter: Record<string, unknown>) {
            return essays.filter((e) => matchesFilter(e, filter)).length;
          },
          async findOne(filter: { _id: ObjectId; userId: string }) {
            return (
              essays.find(
                (e) =>
                  (e._id as ObjectId).equals(filter._id) &&
                  e.userId === filter.userId,
              ) ?? null
            );
          },
        };
      }
      if (name === 'grading_results') {
        return {
          async findOne(filter: { essayId: ObjectId }) {
            return (
              grades.find((g) => (g.essayId as ObjectId).equals(filter.essayId)) ??
              null
            );
          },
        };
      }
      throw new Error(`unexpected collection ${name}`);
    },
  } as never;
}

describe('submission-query-helpers', () => {
  const essayId = new ObjectId();
  const essay = {
    _id: essayId,
    userId: 'user_target',
    content: 'body',
    question: 'Q?',
    task: 'task2',
    type: 'opinion',
    wordCount: 250,
    submittedAt: new Date('2026-07-01T00:00:00.000Z'),
  };

  it('lists only target user essays', async () => {
    const db = makeDb({
      essays: [essay, { ...essay, _id: new ObjectId(), userId: 'other' }],
    });
    const result = await listSubmissionsForUser(db, 'user_target', 1, 10);
    assert.equal(result.total, 1);
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0]?.id, essayId.toHexString());
  });

  it('extraMatch questionId narrows list filter', async () => {
    const otherId = new ObjectId();
    const db = makeDb({
      essays: [
        { ...essay, questionId: 'q1' },
        {
          ...essay,
          _id: otherId,
          questionId: 'q2',
          submittedAt: new Date('2026-07-03T00:00:00.000Z'),
        },
      ],
    });
    const result = await listSubmissionsForUser(db, 'user_target', 1, 10, {
      questionId: 'q1',
    });
    assert.equal(result.total, 1);
    assert.equal(result.items[0]?.id, essayId.toHexString());
  });

  it('404 when submission belongs to another user', async () => {
    const db = makeDb({ essays: [essay] });
    await assert.rejects(
      () => getSubmissionForUser(db, 'other', essayId.toHexString()),
      NotFoundException,
    );
  });

  it('404 on invalid ObjectId', async () => {
    const db = makeDb({ essays: [essay] });
    await assert.rejects(
      () => getSubmissionForUser(db, 'user_target', 'not-an-id'),
      NotFoundException,
    );
  });

  it('returns detail for matching owner', async () => {
    const db = makeDb({
      essays: [essay],
      grades: [
        {
          essayId,
          overallBand: 6.5,
          taskResponse: { band: 6 },
          coherenceCohesion: { band: 6.5 },
          lexicalResource: { band: 7 },
          grammaticalRange: { band: 6.5 },
          errors: [],
          wordCount: 250,
          gradedAt: new Date('2026-07-02T00:00:00.000Z'),
        },
      ],
    });
    const detail = await getSubmissionForUser(db, 'user_target', essayId.toHexString());
    assert.equal(detail.id, essayId.toHexString());
    assert.equal(detail.gradingResult?.overallBand, 6.5);
  });
});
