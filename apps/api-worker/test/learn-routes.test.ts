import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEARN_LESSON_ITEMS, type LearnDraft, type LearnLessonId, type LearnModuleState } from '@writebuddy/contracts';
import {
  aiUsageLogs,
  createD1Client,
  essays,
  learnDrafts,
  learnReminders,
  userDailyQuotas,
  userProgressStats,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { ChatCompleter } from '../src/types';
import { makeMockQueue } from './payment-test-helpers';
import { TOKEN_TO_USER, authHeaders, clearUserTables, makeUserTestDeps } from './user-test-helpers';

const PARAGRAPH =
  'Many people use cars every day, air pollution is very bad. This situation makes city life harder for children and old people who breathe dirty air every single morning.';
const REWRITE = PARAGRAPH.replace('Many people use cars every day, air', 'Because many people drive every day, air');
const PARAPHRASES = ['one', 'two', 'three', 'four', 'five'];

const FEEDBACK = {
  bands: { taskResponse: 6, coherenceCohesion: 6, lexicalResource: 6, grammaticalRange: 7 },
  issues: [
    { kind: 'splice', quote: 'every day, air pollution', problem: 'Hai câu nối bằng dấu phẩy.', hint: 'Dùng một từ nối.' },
    { kind: 'colloc', quote: 'words the learner never wrote', problem: 'Bịa.', hint: 'Bịa.' },
  ],
  praise: 'Ý chính rõ.',
};

type AiAnswer = (call: number) => string | Promise<string>;

function setup(answer: AiAnswer = () => JSON.stringify(FEEDBACK), envOverrides: Partial<WorkerEnv> = {}) {
  const prompts: string[] = [];
  const completeChat: ChatCompleter = async ({ messages }) => {
    prompts.push(messages.map((message) => String(message.content)).join('\n'));
    return { content: await answer(prompts.length), usage: { totalTokens: 9 } };
  };
  const app = createApp(makeUserTestDeps({ completeChat }));
  const testEnv = { ...env, ...envOverrides } as unknown as WorkerEnv;
  const send = (method: string, path: string, body?: unknown, token: keyof typeof TOKEN_TO_USER = 'tok-u1') =>
    app.request(
      path,
      { method, headers: authHeaders(token), body: body === undefined ? undefined : JSON.stringify(body) },
      testEnv,
    );
  return { prompts, send };
}

type Send = ReturnType<typeof setup>['send'];

const allRight = (lessonId: LearnLessonId) =>
  Object.fromEntries(LEARN_LESSON_ITEMS[lessonId].map((itemId) => [itemId, true]));

async function finishLessons(send: Send, lessonIds: LearnLessonId[] = ['1.1', '1.2', '1.3', '1.4']) {
  for (const lessonId of lessonIds) {
    const res = await send('POST', `/learn/lessons/${lessonId}/complete`, { answers: allRight(lessonId) });
    expect(res.status).toBe(200);
  }
}

async function usedGradings(): Promise<number> {
  const rows = await createD1Client(env.DB, 'first-primary').select().from(userDailyQuotas);
  return rows[0]?.count ?? 0;
}

const firstDraft = { draftNo: 1, content: PARAGRAPH, paraphrases: PARAPHRASES };

describe('learn module', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('needs a signed-in user', async () => {
    const app = createApp(makeUserTestDeps());
    expect((await app.request('/learn/module-1', {}, env as unknown as WorkerEnv)).status).toBe(401);
  });

  it('keeps each learner’s progress apart and starts empty', async () => {
    const { send } = setup();
    await send('POST', '/learn/lessons/1.1/complete', { answers: { '1.1/bet': true }, sentence: 'My sentence.' });

    const mine = await (await send('GET', '/learn/module-1')).json<LearnModuleState>();
    expect(mine.lessons).toEqual([
      { lessonId: '1.1', completedAt: '2026-12-20T00:00:00.000Z', sentence: 'My sentence.' },
    ]);
    expect(mine.answers).toEqual({ '1.1/bet': true });
    expect(await (await send('GET', '/learn/module-1', undefined, 'tok-u2')).json()).toEqual({
      lessons: [],
      answers: {},
      drafts: [],
      gradingDraft: null,
      reminderAt: null,
    });
  });

  it('lets a later review turn a wrong answer right, never the other way round', async () => {
    const { send } = setup();
    await send('POST', '/learn/lessons/1.1/complete', { answers: { '1.1/bet': false, '1.1/duel': true }, sentence: 'A.' });
    const res = await send('POST', '/learn/lessons/1.2/complete', {
      answers: { '1.1/bet': true, '1.1/duel': false, '1.2/join-1': false },
    });
    const state = await res.json<LearnModuleState>();
    expect(state.answers).toEqual({ '1.1/bet': true, '1.1/duel': true, '1.2/join-1': false });
    expect(state.lessons.find((lesson) => lesson.lessonId === '1.1')?.sentence).toBe('A.');
  });

  it('refuses locked lessons and unknown questions without saving anything', async () => {
    const { send } = setup();
    expect((await send('POST', '/learn/lessons/1.2/complete', { answers: {} })).status).toBe(409);
    expect((await send('POST', '/learn/lessons/2.1/complete', { answers: {} })).status).toBe(400);
    expect((await send('POST', '/learn/lessons/1.1/complete', { answers: { 'made-up': true } })).status).toBe(400);
    expect((await send('POST', '/learn/lessons/1.1/complete', { answers: { '1.5/pen-1': true } })).status).toBe(400);
    expect((await (await send('GET', '/learn/module-1')).json<LearnModuleState>()).lessons).toEqual([]);
  });

  it('saves a lesson with more answers than D1 allows bound parameters for', async () => {
    const { send } = setup();
    await finishLessons(send);
    const state = await (await send('GET', '/learn/module-1')).json<LearnModuleState>();
    const expected = (['1.1', '1.2', '1.3', '1.4'] as const).flatMap((id) => LEARN_LESSON_ITEMS[id]).length;
    expect(Object.keys(state.answers)).toHaveLength(expected);
  });
});

describe('learn drafts', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('grades a draft, works out the band itself and drops marks that are not in the text', async () => {
    const { send, prompts } = setup();
    await finishLessons(send);
    const res = await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-RateLimit-Remaining')).toBe('2');

    const draft = await res.json<LearnDraft>();
    // (6 + 6 + 6 + 7) / 4 = 6.25, which the app rounds to 6.5.
    expect(draft.overallBand).toBe(6.5);
    expect(draft.issues.map((issue) => issue.quote)).toEqual(['every day, air pollution']);
    expect(draft.paraphrases).toEqual(PARAPHRASES);
    expect(prompts[0]).toContain(PARAGRAPH);
    expect(prompts[0]).toContain('Learner: five');

    const state = await (await send('GET', '/learn/module-1')).json<LearnModuleState>();
    expect(state.drafts).toEqual([draft]);
  });

  it('never touches essays or the learner’s band', async () => {
    const { send } = setup();
    await finishLessons(send);
    await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    const db = createD1Client(env.DB, 'first-primary');
    expect(await db.select().from(essays)).toEqual([]);
    expect(await db.select().from(userProgressStats)).toEqual([]);
    const logs = await db.select().from(aiUsageLogs);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ type: 'learn-draft', totalTokens: 9, error: null });
  });

  it('opens the next lesson only after the rewrite', async () => {
    const { send } = setup();
    await finishLessons(send);
    await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    expect((await send('POST', '/learn/lessons/1.5/complete', { answers: {} })).status).toBe(409);
    await send('POST', '/learn/tasks/c1/drafts', { ...firstDraft, draftNo: 2, content: REWRITE });
    expect((await send('POST', '/learn/lessons/1.5/complete', { answers: {} })).status).toBe(200);
  });

  it('answers a repeated request from the saved draft, free of charge', async () => {
    const { send, prompts } = setup();
    await finishLessons(send);
    const first = await (await send('POST', '/learn/tasks/c1/drafts', firstDraft)).json();
    const again = await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    expect(await again.json()).toEqual(first);
    expect(prompts).toHaveLength(1);
    expect(await usedGradings()).toBe(1);

    const other = await send('POST', '/learn/tasks/c1/drafts', { ...firstDraft, content: REWRITE });
    expect(other.status).toBe(409);
    expect(await usedGradings()).toBe(1);
  });

  it('neither charges nor refuses a draft sent again while it is being graded, even with one grading a day', async () => {
    let answer = (_text: string) => {};
    const { send, prompts } = setup(() => new Promise<string>((resolve) => (answer = resolve)), { DAILY_GRADING_LIMIT: '1' });
    await finishLessons(send);
    const first = send('POST', '/learn/tasks/c1/drafts', firstDraft);
    await vi.waitFor(() => expect(prompts).toHaveLength(1));

    const again = await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    expect(again.status).toBe(202);
    const waiting = await (await send('GET', '/learn/module-1')).json<LearnModuleState>();
    expect(waiting).toMatchObject({ drafts: [], gradingDraft: { taskId: 'c1', draftNo: 1 } });

    answer(JSON.stringify(FEEDBACK));
    expect((await first).status).toBe(200);
    expect(prompts).toHaveLength(1);
    expect(await usedGradings()).toBe(1);
    const done = await (await send('GET', '/learn/module-1')).json<LearnModuleState>();
    expect(done).toMatchObject({ drafts: [{ draftNo: 1 }], gradingDraft: null });
  });

  it('gives back what a grading cost when its Worker died', async () => {
    const { send } = setup(undefined, { DAILY_GRADING_LIMIT: '1' });
    await finishLessons(send);
    const db = createD1Client(env.DB, 'first-primary');
    const abandoned = {
      userId: 'user_1', taskId: 'c1', draftNo: 1, content: PARAGRAPH, paraphrasesJson: '[]', wordCount: 30,
      quotaDateKey: '2026-12-20', createdAt: '2026-12-19T23:58:00.000Z',
    };
    await db.insert(learnDrafts).values({ id: 'dead', ...abandoned });
    await db.insert(userDailyQuotas).values({ userId: 'user_1', date: '2026-12-20', count: 1, createdAt: '2026-12-20T00:00:00.000Z' });

    expect(await (await send('GET', '/learn/module-1')).json()).toMatchObject({ drafts: [], gradingDraft: null });
    expect(await usedGradings()).toBe(0);
    expect((await send('POST', '/learn/tasks/c1/drafts', firstDraft)).status).toBe(200);
  });

  it('finds a quote that differs only in typography, and shows the learner’s own words', async () => {
    const content = PARAGRAPH.replace('very bad.', 'very bad.\nIt isn’t   safe.');
    const issues = [{ ...FEEDBACK.issues[0], quote: "It isn't safe" }];
    const { send } = setup(() => JSON.stringify({ ...FEEDBACK, issues }));
    await finishLessons(send);
    const draft = await (await send('POST', '/learn/tasks/c1/drafts', { ...firstDraft, content })).json<LearnDraft>();
    expect(draft.issues.map((issue) => issue.quote)).toEqual(['It isn’t   safe']);
  });

  it('keeps a grading whose answer is only partly out of form', async () => {
    const [good] = FEEDBACK.issues;
    const { send } = setup(() => JSON.stringify({
      ...FEEDBACK,
      bands: { taskResponse: 3.5, coherenceCohesion: 5.25, lexicalResource: 6, grammaticalRange: 7 },
      issues: [{ ...good, kind: 'task', quote: '' }, { ...good, kind: 'made-up' }, 'nonsense', good],
      praise: '',
    }));
    await finishLessons(send);
    const draft = await (await send('POST', '/learn/tasks/c1/drafts', firstDraft)).json<LearnDraft>();
    expect(draft.bands).toEqual({ taskResponse: 4, coherenceCohesion: 5.5, lexicalResource: 6, grammaticalRange: 7 });
    expect(draft.issues).toEqual([good]);
    expect(draft.praise).not.toBe('');
  });

  it.each([
    ['an answer that is not JSON', () => 'Sorry'],
    ['a band that does not exist', () => JSON.stringify({ ...FEEDBACK, bands: { ...FEEDBACK.bands, taskResponse: 11 } })],
    ['marks that quote nothing in the text', () => JSON.stringify({ ...FEEDBACK, issues: FEEDBACK.issues.slice(1) })],
    ['marks that are all out of form', () => JSON.stringify({ ...FEEDBACK, issues: [{ ...FEEDBACK.issues[0], quote: '' }] })],
    ['an answer without marks', () => JSON.stringify({ ...FEEDBACK, issues: undefined })],
    ['a provider error', () => Promise.reject(new Error('timeout'))],
  ])('gives the grading back after %s', async (_name, answer) => {
    const { send } = setup(answer);
    await finishLessons(send);
    const res = await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    expect(res.status).toBe(502);
    expect(await usedGradings()).toBe(0);
    const db = createD1Client(env.DB, 'first-primary');
    expect(await db.select().from(learnDrafts)).toEqual([]);
    expect((await db.select().from(aiUsageLogs))[0]?.error).toBeTruthy();
  });

  it('stops at the daily limit with the same answer as essay grading', async () => {
    const { send, prompts } = setup(undefined, { DAILY_GRADING_LIMIT: '1' });
    await finishLessons(send);
    await send('POST', '/learn/tasks/c1/drafts', firstDraft);
    const res = await send('POST', '/learn/tasks/c1/drafts', { ...firstDraft, draftNo: 2, content: REWRITE });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: 'QUOTA_EXCEEDED', resetAt: '2026-12-21T00:00:00.000Z' });
    expect(prompts).toHaveLength(1);
    expect(await usedGradings()).toBe(1);
  });

  it('refuses locked tasks, short texts and drafts out of order, all free of charge', async () => {
    const { send, prompts } = setup();
    expect((await send('POST', '/learn/tasks/c1/drafts', firstDraft)).status).toBe(409);
    await finishLessons(send);
    expect((await send('POST', '/learn/tasks/c2/drafts', { draftNo: 1, content: PARAGRAPH })).status).toBe(409);
    expect((await send('POST', '/learn/tasks/c1/drafts', { ...firstDraft, content: 'Too short.' })).status).toBe(400);
    expect((await send('POST', '/learn/tasks/c1/drafts', { ...firstDraft, draftNo: 2 })).status).toBe(409);
    expect((await send('POST', '/learn/tasks/c1/drafts', { draftNo: 1, content: PARAGRAPH })).status).toBe(400);
    expect(prompts).toEqual([]);
    expect(await usedGradings()).toBe(0);
  });
});

describe('learn reminder', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
  });

  it('queues one message per time, shows the reminder and cancels it', async () => {
    const { sent, queue } = makeMockQueue();
    const { send } = setup(undefined, { EVENTS_QUEUE: queue });
    const remindAt = '2026-12-21T05:00:00.000Z';
    expect((await send('PUT', '/learn/reminder', { remindAt })).status).toBe(200);
    await send('PUT', '/learn/reminder', { remindAt });
    expect(sent).toEqual([{ type: 'learn.reminder', userId: 'user_1', remindAt }]);
    expect((await (await send('GET', '/learn/module-1')).json<LearnModuleState>()).reminderAt).toBe(remindAt);

    await send('DELETE', '/learn/reminder');
    expect((await (await send('GET', '/learn/module-1')).json<LearnModuleState>()).reminderAt).toBeNull();
  });

  it('stops promising a reminder once the learner has gone on, until they ask again', async () => {
    const { sent, queue } = makeMockQueue();
    const { send } = setup(undefined, { EVENTS_QUEUE: queue });
    const remindAt = '2026-12-21T05:00:00.000Z';
    const reminderAt = async () => (await (await send('GET', '/learn/module-1')).json<LearnModuleState>()).reminderAt;
    await send('PUT', '/learn/reminder', { remindAt });
    const db = createD1Client(env.DB, 'first-primary');
    await db.update(learnReminders).set({ requestedAt: '2026-12-19T23:00:00.000Z' });
    expect(await reminderAt()).toBe(remindAt);
    await finishLessons(send, ['1.1']);
    expect(await reminderAt()).toBeNull();

    expect((await send('PUT', '/learn/reminder', { remindAt })).status).toBe(200);
    expect(await reminderAt()).toBe(remindAt);
    expect(sent).toHaveLength(1);
  });

  it('sends no second reminder within ten hours of the last one', async () => {
    const { sent, queue } = makeMockQueue();
    const { send } = setup(undefined, { EVENTS_QUEUE: queue });
    const db = createD1Client(env.DB, 'first-primary');
    const justSent = '2026-12-19T23:00:00.000Z';
    await db.insert(learnReminders).values({ userId: 'user_1', remindAt: null, requestedAt: justSent, lastSentAt: justSent });
    expect((await send('PUT', '/learn/reminder', { remindAt: '2026-12-20T05:00:00.000Z' })).status).toBe(400);
    expect((await send('PUT', '/learn/reminder', { remindAt: '2026-12-20T10:00:00.000Z' })).status).toBe(200);
    expect(sent).toHaveLength(1);
  });

  it('refuses the past and the far future', async () => {
    const { sent, queue } = makeMockQueue();
    const { send } = setup(undefined, { EVENTS_QUEUE: queue });
    for (const remindAt of ['2026-12-19T05:00:00.000Z', '2026-12-25T05:00:00.000Z', 'tomorrow']) {
      expect((await send('PUT', '/learn/reminder', { remindAt })).status).toBe(400);
    }
    expect(sent).toEqual([]);
  });

  it('does not promise a reminder that could not be queued', async () => {
    const broken = { send: async () => Promise.reject(new Error('queue down')) } as unknown as Queue;
    const { send } = setup(undefined, { EVENTS_QUEUE: broken as WorkerEnv['EVENTS_QUEUE'] });
    expect((await send('PUT', '/learn/reminder', { remindAt: '2026-12-21T05:00:00.000Z' })).status).toBe(500);
    expect((await (await send('GET', '/learn/module-1')).json<LearnModuleState>()).reminderAt).toBeNull();
  });
});
