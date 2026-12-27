import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { createD1Client, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { EDITOR_TOKEN, verifyTestAdminToken, withAdminEnv } from './admin-test-helpers';
import { FIXED_NOW } from './fixtures';
import {
  IMAGE_HASH,
  IMAGE_URL,
  laggingD1,
  makeImageFetch,
  makeInventoryJson,
  makeTask1Chat,
  makeVision,
  readQuestion,
  seedTask1Question,
  VISION_OUTPUT,
} from './task1-visual-test-helpers';
import { clearPublicTables, interleaveD1 } from './test-helpers';

const SURFACES = ['writing-guide', 'collocations', 'sample-essay'] as const;

function setup(readTask1VisualWithOpenAi = makeVision()) {
  const completeChat = makeTask1Chat();
  const fetchFn = makeImageFetch();
  const app = createApp({
    completeChat,
    fetchFn,
    readTask1VisualWithOpenAi,
    verifyAuthToken: verifyTestAdminToken,
    now: () => new Date(FIXED_NOW),
  });
  const open = (id: string, surface: string, requestEnv: WorkerEnv = env) =>
    app.request(`/writing-questions/${id}/${surface}`, undefined, requestEnv);
  return { app, completeChat, fetchFn, vision: readTask1VisualWithOpenAi, open };
}

describe('Task 1 visual inventory created on first use', () => {
  let errorLog: MockInstance<typeof console.error>;

  beforeEach(async () => {
    await clearPublicTables(env.DB);
    errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores the inventory on first open, then reads it without fetching the image or calling the model', async () => {
    await seedTask1Question({ id: 'q_first' });
    const { open, fetchFn, vision } = setup();

    expect((await open('q_first', 'writing-guide')).status).toBe(200);
    expect(vision).toHaveBeenCalledTimes(1);
    expect(vision.mock.calls[0]![0].imageUrl).toBe(IMAGE_URL);
    const stored = await readQuestion('q_first');
    expect(JSON.parse(stored.visualInventoryJson!)).toEqual(JSON.parse(makeInventoryJson()));
    expect(stored).toMatchObject({ status: 'published', updatedAt: FIXED_NOW });

    expect((await open('q_first', 'writing-guide')).status).toBe(200);
    expect((await open('q_first', 'collocations')).status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(vision).toHaveBeenCalledTimes(1);
  });

  it.each(SURFACES)('serves %s for a question that starts without an inventory', async (surface) => {
    await seedTask1Question({ id: 'q_null' });
    const { open, vision } = setup();

    expect((await open('q_null', surface)).status).toBe(200);
    expect(vision).toHaveBeenCalledTimes(1);
  });

  it('serves guide and collocations requested together and stores one inventory for both', async () => {
    await seedTask1Question({ id: 'q_pair' });
    const { open, vision } = setup();

    const responses = await Promise.all([open('q_pair', 'writing-guide'), open('q_pair', 'collocations')]);
    expect(responses.map((res) => res.status)).toEqual([200, 200]);
    const calls = vision.mock.calls.length;

    expect((await open('q_pair', 'sample-essay')).status).toBe(200);
    expect(vision).toHaveBeenCalledTimes(calls);
  });

  it('reads the image once when sample-essay builds everything while the replica lags', async () => {
    await seedTask1Question({ id: 'q_lag' });
    const { open, fetchFn, vision } = setup();
    const laggingEnv = { ...env, DB: laggingD1(env.DB) } as WorkerEnv;

    expect((await open('q_lag', 'sample-essay', laggingEnv)).status).toBe(200);
    expect((await open('q_lag', 'writing-guide', laggingEnv)).status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(vision).toHaveBeenCalledTimes(1);
  });

  it('repairs an unusable model answer once, then gives up', async () => {
    await seedTask1Question({ id: 'q_repair' });
    const empty = { visualType: 'map', features: [] };
    const repaired = setup(makeVision(empty, VISION_OUTPUT));
    expect((await repaired.open('q_repair', 'collocations')).status).toBe(200);
    expect(repaired.vision).toHaveBeenCalledTimes(2);
    expect(repaired.vision.mock.calls[1]![0].user).toContain('empty_features');

    await seedTask1Question({ id: 'q_broken' });
    const broken = setup(makeVision(empty, empty));
    expect((await broken.open('q_broken', 'collocations')).status).toBe(503);
    expect(broken.vision).toHaveBeenCalledTimes(2);
    expect((await readQuestion('q_broken')).visualInventoryJson).toBeNull();
  });

  it.each([
    ['no image', null],
    ['an image host that is not allowed', 'https://cdn.example.com/chart.png'],
  ])('answers 503 without any AI call for a question with %s', async (_label, sourceImageUrl) => {
    await seedTask1Question({ id: 'q_blocked', sourceImageUrl });
    const { open, completeChat, fetchFn, vision } = setup();

    for (const surface of SURFACES) {
      expect((await open('q_blocked', surface)).status).toBe(503);
    }
    expect(errorLog.mock.calls[0]![0]).toContain('Missing or invalid Task 1 visual');
    expect(fetchFn).not.toHaveBeenCalled();
    expect(vision).not.toHaveBeenCalled();
    expect(completeChat).not.toHaveBeenCalled();
  });

  it('uses the inventory another request saved first', async () => {
    await seedTask1Question({ id: 'q_race' });
    const winner = makeInventoryJson({ features: [{ label: 'Boating lake', change: 'appear' }] });
    const { open, completeChat, vision } = setup();
    const racingDb = interleaveD1(env.DB, /^update "writing_questions"/i, async () => {
      await createD1Client(env.DB, 'first-primary')
        .update(writingQuestions)
        .set({ visualInventoryJson: winner })
        .where(eq(writingQuestions.id, 'q_race'));
    });

    expect((await open('q_race', 'writing-guide', { ...env, DB: racingDb } as WorkerEnv)).status).toBe(200);
    expect(vision).toHaveBeenCalledTimes(1);
    expect((await readQuestion('q_race')).visualInventoryJson).toBe(winner);
    const prompt = JSON.stringify(completeChat.mock.calls[0]![0].messages);
    expect(prompt).toContain('Boating lake');
    expect(prompt).not.toContain('Bandstand');
  });

  it('does not save an inventory of the old image when the image changes meanwhile', async () => {
    await seedTask1Question({ id: 'q_moved' });
    const { open, completeChat } = setup();
    const racingDb = interleaveD1(env.DB, /^update "writing_questions"/i, async () => {
      await createD1Client(env.DB, 'first-primary')
        .update(writingQuestions)
        .set({ sourceImageUrl: 'https://cms.youpass.vn/assets/other.png' })
        .where(eq(writingQuestions.id, 'q_moved'));
    });

    expect((await open('q_moved', 'writing-guide', { ...env, DB: racingDb } as WorkerEnv)).status).toBe(503);
    expect((await readQuestion('q_moved')).visualInventoryJson).toBeNull();
    expect(completeChat).not.toHaveBeenCalled();
  });

  it('only updates the URL when the same image moved', async () => {
    await seedTask1Question({
      id: 'q_restamp',
      visualInventoryJson: makeInventoryJson({ imageUrl: 'https://cms.youpass.vn/assets/old.png' }),
    });
    const { open, vision } = setup();

    expect((await open('q_restamp', 'writing-guide')).status).toBe(200);
    expect(vision).not.toHaveBeenCalled();
    expect((await readQuestion('q_restamp')).visualInventoryJson).toBe(makeInventoryJson());
  });

  it.each([
    ['the image content differs', { imageUrl: 'https://cms.youpass.vn/assets/old.png', imageContentHash: 'old' }],
    ['its version is outdated', { version: '2020-01-01-v1' }],
  ])('replaces a stored inventory when %s', async (_label, overrides) => {
    await seedTask1Question({ id: 'q_stale', visualInventoryJson: makeInventoryJson(overrides) });
    const { open, vision } = setup();

    expect((await open('q_stale', 'writing-guide')).status).toBe(200);
    expect(vision).toHaveBeenCalledTimes(1);
    expect(JSON.parse((await readQuestion('q_stale')).visualInventoryJson!)).toMatchObject({
      imageContentHash: IMAGE_HASH,
      imageUrl: IMAGE_URL,
    });
  });

  it.each([
    ['describes the new image when it was replaced at the same URL', 'hash-of-the-old-image', 1],
    ['keeps the inventory when the image is unchanged', IMAGE_HASH, 0],
  ])('forced regeneration %s', async (_label, imageContentHash, visionCalls) => {
    await seedTask1Question({ id: 'q_force', visualInventoryJson: makeInventoryJson({ imageContentHash }) });
    const { app, fetchFn, vision } = setup();

    for (const surface of SURFACES) {
      const res = await app.request(
        `/admin/questions/q_force/generate-${surface}?force=true`,
        { method: 'POST', headers: { Authorization: `Bearer ${EDITOR_TOKEN}` } },
        withAdminEnv(env as WorkerEnv),
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ validity: 'current' });
    }
    expect(fetchFn).toHaveBeenCalledTimes(SURFACES.length);
    expect(vision).toHaveBeenCalledTimes(visionCalls);
    const stored = JSON.parse((await readQuestion('q_force')).visualInventoryJson!) as unknown;
    expect(stored).toEqual(JSON.parse(makeInventoryJson()));
  });

  it('generates all surfaces of a draft for an editor and reports them current while reads lag', async () => {
    await seedTask1Question({ id: 'q_draft', status: 'draft' });
    const { app, open, vision } = setup();
    const adminEnv = withAdminEnv(env as WorkerEnv, { DB: laggingD1(env.DB) });

    expect((await open('q_draft', 'writing-guide')).status).toBe(404);
    for (const surface of SURFACES) {
      const res = await app.request(
        `/admin/questions/q_draft/generate-${surface}`,
        { method: 'POST', headers: { Authorization: `Bearer ${EDITOR_TOKEN}` } },
        adminEnv,
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ questionId: 'q_draft', validity: 'current' });
    }
    expect(vision).toHaveBeenCalledTimes(1);
    expect((await readQuestion('q_draft')).status).toBe('draft');
  });
});
