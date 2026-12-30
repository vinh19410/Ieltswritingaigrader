import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { writingStreakResponseSchema } from '@writebuddy/contracts';
import { createD1Client, essays, gradingJobs, gradingResults } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { authHeaders, clearUserTables, makeUserTestDeps } from './user-test-helpers';

/** Wednesday 30 December 2026, 10:00 in Vietnam. Its week began on Monday 28 December. */
const NOW = '2026-12-30T03:00:00.000Z';
const db = createD1Client(env.DB, 'first-primary');

interface SeedEssay {
  id: string;
  /** When the learner pressed submit. */
  sentAt: string;
  /** When the result was saved, if later. */
  savedAt?: string;
  task?: 'task1' | 'task2';
  words?: number;
  userId?: string;
  /** `null` for an essay moved over from the old API. */
  job?: string | null;
  fullTestTask?: boolean;
  isGraded?: boolean;
}

async function seedEssay({
  id, sentAt, savedAt = sentAt, task = 'task2', words = 260, userId = 'user_1',
  job = `job_${id}`, fullTestTask = false, isGraded = true,
}: SeedEssay) {
  if (job) {
    await db.insert(gradingJobs).values({
      id: job, userId, idempotencyKey: `key_${job}`, kind: fullTestTask ? 'full_test' : 'single',
      status: 'completed', quotaDateKey: '2026-12-30', createdAt: sentAt, updatedAt: savedAt,
    }).onConflictDoNothing();
  }
  await db.insert(essays).values({
    id, userId, task, type: 'opinion', submittedAt: savedAt, content: 'c', question: 'q', wordCount: words,
    jobId: job && (fullTestTask ? `${job}:${task}` : job),
  });
  if (!isGraded) return;
  await db.insert(gradingResults).values({
    id: `g_${id}`, userId, essayId: id, task, overallBand: 6, trBand: 6, ccBand: 6, lrBand: 6, grBand: 6,
    errorSummaryJson: '[]', resultJson: '{}', gradedAt: savedAt,
  });
}

async function readStreak(now = NOW) {
  const app = createApp(makeUserTestDeps({ now: () => new Date(now) }));
  const response = await app.request('/tracking/streak', { headers: authHeaders() }, env);
  expect(response.status).toBe(200);
  return writingStreakResponseSchema.parse(await response.json());
}

describe('GET /tracking/streak', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
    await db.delete(gradingJobs);
  });

  it('needs a signed-in learner', async () => {
    const response = await createApp(makeUserTestDeps()).request('/tracking/streak', {}, env);
    expect(response.status).toBe(401);
  });

  it('is empty before the first essay', async () => {
    expect(await readStreak()).toMatchObject({ currentWeeks: 0, longestWeeks: 0, isThisWeekDone: false });
  });

  it('counts weeks in a row, and several essays in a week once', async () => {
    await seedEssay({ id: 'a', sentAt: '2026-12-15T03:00:00.000Z' });
    await seedEssay({ id: 'b', sentAt: '2026-12-22T03:00:00.000Z' });
    await seedEssay({ id: 'd', sentAt: '2026-12-29T05:00:00.000Z' });
    await seedEssay({ id: 'c', sentAt: '2026-12-29T03:00:00.000Z' });
    await seedEssay({ id: 'e', sentAt: '2026-12-30T02:00:00.000Z' });
    expect(await readStreak()).toMatchObject({
      currentWeeks: 3, longestWeeks: 3, isThisWeekDone: true, thisWeekSubmissionId: 'c',
    });
  });

  it.each([
    ['task1', 149, false],
    ['task1', 150, true],
    ['task2', 249, false],
    ['task2', 250, true],
  ] as const)('%s of %i words keeps the week: %s', async (task, words, isKept) => {
    await seedEssay({ id: 'a', sentAt: '2026-12-29T03:00:00.000Z', task, words });
    expect((await readStreak()).isThisWeekDone).toBe(isKept);
  });

  it('uses the time of sending when the grading ends in the next week', async () => {
    // Sunday 23:59 in Vietnam, saved on Monday.
    await seedEssay({ id: 'a', sentAt: '2026-12-27T16:59:00.000Z', savedAt: '2026-12-27T17:02:00.000Z' });
    expect(await readStreak()).toMatchObject({ currentWeeks: 1, isThisWeekDone: false });
  });

  it('finds the time of sending for both essays of a Full Test', async () => {
    const times = { sentAt: '2026-12-27T16:59:00.000Z', savedAt: '2026-12-27T17:02:00.000Z' };
    await seedEssay({ id: 'a', ...times, task: 'task1', words: 90, job: 'job_full', fullTestTask: true });
    await seedEssay({ id: 'b', ...times, task: 'task2', job: 'job_full', fullTestTask: true });
    expect(await readStreak()).toMatchObject({ currentWeeks: 1, isThisWeekDone: false });
  });

  it('counts essays without a grading job by the time they were saved', async () => {
    await seedEssay({ id: 'a', sentAt: '2026-12-22T03:00:00.000Z', job: null });
    expect((await readStreak()).currentWeeks).toBe(1);
  });

  it('leaves out ungraded essays and those of other learners', async () => {
    await seedEssay({ id: 'a', sentAt: '2026-12-29T03:00:00.000Z', isGraded: false });
    await seedEssay({ id: 'b', sentAt: '2026-12-29T03:00:00.000Z', userId: 'user_2' });
    expect((await readStreak()).currentWeeks).toBe(0);
  });

  it('drops to zero once a week has passed without an essay, and keeps the record', async () => {
    await seedEssay({ id: 'a', sentAt: '2026-12-15T03:00:00.000Z' });
    await seedEssay({ id: 'b', sentAt: '2026-12-22T03:00:00.000Z' });
    // The last moment of the open week, then the first of the next.
    expect((await readStreak('2027-01-03T16:59:59.000Z')).currentWeeks).toBe(2);
    expect(await readStreak('2027-01-03T17:00:00.000Z')).toMatchObject({
      currentWeeks: 0, longestWeeks: 2, previousWeeks: 2,
    });
  });
});
