import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1Client, writingQuestions } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { readSurfaceRow, upsertSurfaceRow } from '../src/services/learning-content-ai';
import { parseVisualInventoryJson } from '../src/services/surface-task1-guard';
import type { ChatCompletionInput } from '../src/types';
import {
  FIXED_NOW,
  VALID_COLLOCATIONS,
  VALID_TASK2_GUIDE,
  VALID_TASK2_SAMPLE_ESSAY,
} from './fixtures';
import { clearPublicTables } from './test-helpers';

async function seedQuestion(overrides: Partial<typeof writingQuestions.$inferInsert> & { id: string }) {
  const db = createD1Client(env.DB, 'first-primary');
  await db.insert(writingQuestions).values({
    contentHash: `h_${overrides.id}`,
    task: 'task2',
    type: 'agree or disagree',
    status: 'published',
    title: 'Online Education',
    promptText: 'Online learning is replacing classrooms. To what extent do you agree?',
    tagsJson: '["education"]',
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  });
}

function classifyPrompt(req: ChatCompletionInput): 'collocations' | 'sample_essay' | 'writing_guide' {
  if (req.maxTokens === 6_000) return 'collocations';
  if (req.maxTokens === 12_000) return 'writing_guide';
  return 'sample_essay';
}

describe('Learning surfaces regression tests (CAS, Task 1 guard, sample-essay anchors)', () => {
  beforeEach(async () => {
    await clearPublicTables(env.DB);
  });

  it('enforces CAS upsert: null uses onConflictDoNothing, matchingPrev updates, stalePrev skips', async () => {
    await seedQuestion({ id: 'q_cas' });
    const db = createD1Client(env.DB, 'first-primary');

    const rowV1 = {
      questionId: 'q_cas',
      surfaceType: 'writing_guide' as const,
      version: 'v1',
      sourceHash: 'hash_v1',
      generatedAt: '2026-12-20T00:00:00.000Z',
      payloadJson: '{"sections":["admin"]}',
    };
    const rowV2 = {
      ...rowV1,
      sourceHash: 'hash_v2',
      generatedAt: '2026-12-20T00:05:00.000Z',
      payloadJson: '{"sections":["stale-job"]}',
    };
    const rowV3 = {
      ...rowV1,
      sourceHash: 'hash_v3',
      generatedAt: '2026-12-20T00:10:00.000Z',
      payloadJson: '{"sections":["updated"]}',
    };

    await upsertSurfaceRow(env, rowV1, null);
    await upsertSurfaceRow(env, rowV2, null);
    expect(await readSurfaceRow(db, 'q_cas', 'writing_guide', 'v1')).toMatchObject({
      sourceHash: 'hash_v1',
      payloadJson: '{"sections":["admin"]}',
    });

    await upsertSurfaceRow(env, rowV3, {
      sourceHash: 'wrong_hash',
      generatedAt: rowV1.generatedAt,
    });
    expect(await readSurfaceRow(db, 'q_cas', 'writing_guide', 'v1')).toMatchObject({
      sourceHash: 'hash_v1',
      payloadJson: '{"sections":["admin"]}',
    });

    await upsertSurfaceRow(env, rowV3, {
      sourceHash: rowV1.sourceHash,
      generatedAt: rowV1.generatedAt,
    });
    expect(await readSurfaceRow(db, 'q_cas', 'writing_guide', 'v1')).toMatchObject({
      sourceHash: 'hash_v3',
      generatedAt: '2026-12-20T00:10:00.000Z',
      payloadJson: '{"sections":["updated"]}',
    });
  });

  it('blocks Task 1 surfaces with 503 and 0 LLM calls when visual_inventory_json is missing or {}', async () => {
    expect(parseVisualInventoryJson('{}')).toBeUndefined();
    expect(
      parseVisualInventoryJson(
        JSON.stringify({
          visualType: 'map',
          imageContentHash: '   ',
          imageUrl: 'https://cdn.example.com/a.png',
          version: '2026-08-18-v1',
          features: [{ label: 'Park', change: 'appear' }],
        }),
      ),
    ).toBeUndefined();

    await seedQuestion({
      id: 'q_t1_missing',
      task: 'task1',
      type: 'bar chart',
      sourceImageUrl: 'https://cdn.example.com/chart.png',
      visualInventoryJson: null,
    });
    await seedQuestion({
      id: 'q_t1_empty',
      task: 'task1',
      type: 'bar chart',
      sourceImageUrl: 'https://cdn.example.com/chart.png',
      visualInventoryJson: '{}',
    });

    const completeChat = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp({ completeChat, now: () => new Date(FIXED_NOW) });

    try {
      for (const id of ['q_t1_missing', 'q_t1_empty']) {
        for (const surface of ['writing-guide', 'collocations', 'sample-essay']) {
          const res = await app.request(`/writing-questions/${id}/${surface}`, undefined, env);
          expect(res.status).toBe(503);
        }
      }
      expect(completeChat).toHaveBeenCalledTimes(0);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('auto-anchors writing_guide and collocations on sample-essay miss so subsequent calls hit cache', async () => {
    await seedQuestion({ id: 'q_anchor' });

    const completeChat = vi.fn(async (req: ChatCompletionInput) => {
      const kind = classifyPrompt(req);
      if (kind === 'collocations') {
        return { content: JSON.stringify(VALID_COLLOCATIONS), finishReason: 'stop' };
      }
      if (kind === 'sample_essay') {
        return { content: JSON.stringify(VALID_TASK2_SAMPLE_ESSAY), finishReason: 'stop' };
      }
      return { content: JSON.stringify(VALID_TASK2_GUIDE), finishReason: 'stop' };
    });

    const app = createApp({ completeChat, now: () => new Date(FIXED_NOW) });

    const sampleRes = await app.request('/writing-questions/q_anchor/sample-essay', undefined, env);
    expect(sampleRes.status).toBe(200);
    expect(completeChat).toHaveBeenCalledTimes(3);

    const guideRes = await app.request('/writing-questions/q_anchor/writing-guide', undefined, env);
    const collRes = await app.request('/writing-questions/q_anchor/collocations', undefined, env);
    const sampleHit = await app.request('/writing-questions/q_anchor/sample-essay', undefined, env);
    expect([guideRes.status, collRes.status, sampleHit.status]).toEqual([200, 200, 200]);
    expect(completeChat).toHaveBeenCalledTimes(3);
  });

  it('continues Task 2 sample-essay without collocation anchor when collocation generation fails', async () => {
    await seedQuestion({ id: 'q_t2_nocol' });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const completeChat = vi.fn(async (req: ChatCompletionInput) => {
      const kind = classifyPrompt(req);
      if (kind === 'collocations') throw new Error('Collocation provider down');
      if (kind === 'sample_essay') {
        return { content: JSON.stringify(VALID_TASK2_SAMPLE_ESSAY), finishReason: 'stop' };
      }
      return { content: JSON.stringify(VALID_TASK2_GUIDE), finishReason: 'stop' };
    });

    try {
      const app = createApp({ completeChat, now: () => new Date(FIXED_NOW) });
      const res = await app.request('/writing-questions/q_t2_nocol/sample-essay', undefined, env);
      expect(res.status).toBe(200);
      expect(completeChat).toHaveBeenCalledTimes(3);
      const guideHit = await app.request('/writing-questions/q_t2_nocol/writing-guide', undefined, env);
      expect(guideHit.status).toBe(200);
      expect(completeChat).toHaveBeenCalledTimes(3);
    } finally {
      warnSpy.mockRestore();
    }
  });
});
