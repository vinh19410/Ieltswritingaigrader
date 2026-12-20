import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createD1Client,
  emailLeads,
  emailLeadSources,
  vocabularyCache,
  writingQuestions,
  writingQuestionSurfaces,
} from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import {
  FIXED_NOW,
  VALID_COLLOCATIONS,
  VALID_TASK2_GUIDE,
  VALID_TASK2_SAMPLE_ESSAY,
  VALID_VOCAB_RESULT,
} from './fixtures';
import { clearPublicTables, seedSampleQuestions, spySessionModes } from './test-helpers';

const JSON_HEADERS = { 'content-type': 'application/json' };

describe('Phase 01a Public/Read Routes on workerd', () => {
  beforeEach(async () => {
    await clearPublicTables(env.DB);
  });

  it('serves /health (first-primary) and /version with 0 x-d1-bookmark headers', async () => {
    const { modes, env: spiedEnv } = spySessionModes(env);
    const app = createApp();

    const health = await app.request('/health', undefined, spiedEnv);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', db: 'd1' });
    expect(health.headers.get('x-d1-bookmark')).toBeNull();
    expect(modes).toEqual(['first-primary']);

    const version = await app.request('/version', undefined, spiedEnv);
    expect(version.status).toBe(200);
    expect(await version.json()).toEqual({
      version: '0.0.1',
      gitSha: 'local',
      buildAt: '1970-01-01T00:00:00.000Z',
    });
    expect(version.headers.get('x-d1-bookmark')).toBeNull();
  });

  it('filters, paginates, and sorts writing-questions via first-unconstrained', async () => {
    await seedSampleQuestions(env.DB);
    const { modes, env: spiedEnv } = spySessionModes(env);
    const app = createApp();

    const listRes = await app.request(
      '/writing-questions?task=task2&type=agree%20or%20disagree&limit=1&offset=0',
      undefined,
      spiedEnv,
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get('x-d1-bookmark')).toBeNull();
    const listBody = (await listRes.json()) as { items: Array<{ id: string }>; total: number };
    expect(listBody.total).toBe(2);
    expect(listBody.items.map((i) => i.id)).toEqual(['q_2']);

    const oneRes = await app.request('/writing-questions/q_3', undefined, spiedEnv);
    expect(oneRes.status).toBe(200);
    expect(await oneRes.json()).toMatchObject({
      id: 'q_3',
      task: 'task1',
      imageUrl: 'https://cdn.example.com/c.png',
      tags: ['charts'],
    });

    const emptyLimitRes = await app.request('/writing-questions?limit=&offset=', undefined, spiedEnv);
    expect(emptyLimitRes.status).toBe(200);
    const emptyLimitBody = (await emptyLimitRes.json()) as { items: Array<{ id: string }>; total: number };
    expect(emptyLimitBody.total).toBe(3);
    expect(emptyLimitBody.items).toHaveLength(3);

    const draftRes = await app.request('/writing-questions/q_draft', undefined, spiedEnv);
    expect(draftRes.status).toBe(404);
    expect(modes).toEqual([
      'first-unconstrained',
      'first-unconstrained',
      'first-unconstrained',
      'first-unconstrained',
    ]);
  });

  it('generates 3 surfaces on miss (first-primary write), serves cache hit, and handles 404/503', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_surf',
      contentHash: 'h_surf',
      task: 'task2',
      type: 'agree or disagree',
      status: 'published',
      title: 'Online Education',
      promptText: 'Online learning is replacing classrooms. To what extent do you agree?',
      tagsJson: '["education"]',
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
    });

    const completeChat = vi
      .fn()
      .mockResolvedValueOnce({ content: JSON.stringify(VALID_TASK2_GUIDE), finishReason: 'stop' })
      .mockResolvedValueOnce({ content: JSON.stringify(VALID_COLLOCATIONS), finishReason: 'stop' })
      .mockResolvedValueOnce({
        content: JSON.stringify(VALID_TASK2_SAMPLE_ESSAY),
        finishReason: 'stop',
      });

    const app = createApp({ completeChat, now: () => new Date(FIXED_NOW) });
    const { modes, env: spiedEnv } = spySessionModes(env);

    const gMiss = await app.request('/writing-questions/q_surf/writing-guide', undefined, spiedEnv);
    const cMiss = await app.request('/writing-questions/q_surf/collocations', undefined, spiedEnv);
    const sMiss = await app.request('/writing-questions/q_surf/sample-essay', undefined, spiedEnv);
    expect([gMiss.status, cMiss.status, sMiss.status]).toEqual([200, 200, 200]);
    expect(gMiss.headers.get('x-d1-bookmark')).toBeNull();
    expect(completeChat).toHaveBeenCalledTimes(3);
    expect(modes).toEqual([
      'first-unconstrained', 'first-primary',
      'first-unconstrained', 'first-primary',
      'first-unconstrained', 'first-primary',
    ]);

    modes.length = 0;
    const gHit = await app.request('/writing-questions/q_surf/writing-guide', undefined, spiedEnv);
    const cHit = await app.request('/writing-questions/q_surf/collocations', undefined, spiedEnv);
    const sHit = await app.request('/writing-questions/q_surf/sample-essay', undefined, spiedEnv);
    expect([gHit.status, cHit.status, sHit.status]).toEqual([200, 200, 200]);
    expect(completeChat).toHaveBeenCalledTimes(3);
    expect(modes).toEqual(['first-unconstrained', 'first-unconstrained', 'first-unconstrained']);

    expect((await app.request('/writing-questions/missing/writing-guide', undefined, spiedEnv)).status).toBe(404);

    await db.delete(writingQuestionSurfaces);
    const failApp = createApp({
      completeChat: async () => {
        throw new Error('Upstream AI down');
      },
    });
    expect((await failApp.request('/writing-questions/q_surf/collocations', undefined, spiedEnv)).status).toBe(503);
  });

  it('serves vocabulary/lookup (first-unconstrained) and email-leads (first-primary 201 + batch)', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(vocabularyCache).values({
      word: 'ubiquitous',
      direction: 'en-vi',
      payloadJson: JSON.stringify(VALID_VOCAB_RESULT),
      updatedAt: FIXED_NOW,
    });

    const { modes, env: spiedEnv } = spySessionModes(env);
    const app = createApp({ now: () => new Date(FIXED_NOW) });
    const post = (path: string, body: unknown) =>
      app.request(path, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) }, spiedEnv);

    const vocabHit = await post('/vocabulary/lookup', { word: '  Ubiquitous ', direction: 'en-vi' });
    expect(vocabHit.status).toBe(200);
    expect(await vocabHit.json()).toEqual({ cached: true, result: VALID_VOCAB_RESULT });

    const vocabMiss = await post('/vocabulary/lookup', { word: 'nonexistent', direction: 'en-vi' });
    expect(vocabMiss.status).toBe(404);
    expect(await vocabMiss.json()).toMatchObject({
      statusCode: 404,
      message: 'Từ này chưa có trong từ điển',
    });

    expect((await post('/vocabulary/lookup', { word: '', direction: 'bad' })).status).toBe(400);
    expect((await post('/email-leads', { email: 'not-an-email', source: 'landing_page' })).status).toBe(400);

    const lead1 = await post('/email-leads', { email: 'Learner@Example.com', source: 'landing_page' });
    const lead2 = await post('/email-leads', { email: 'learner@example.com', source: 'landing_page' });
    const lead3 = await post('/email-leads', { email: 'learner@example.com', source: 'post_grading' });
    expect([lead1.status, lead2.status, lead3.status]).toEqual([201, 201, 201]);
    expect(lead1.headers.get('x-d1-bookmark')).toBeNull();

    const leads = await db.select().from(emailLeads);
    const sources = await db.select().from(emailLeadSources);
    expect(leads[0]?.submissionCount).toBe(3);
    expect(leads[0]?.primarySource).toBe('landing_page');
    expect(sources.map((s) => s.source).sort()).toEqual(['landing_page', 'post_grading']);
    expect(modes).toEqual([
      'first-unconstrained', 'first-unconstrained', 'first-unconstrained',
      'first-primary', 'first-primary', 'first-primary', 'first-primary',
    ]);
  });
});
