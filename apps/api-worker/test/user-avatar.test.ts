import { env } from 'cloudflare:test';
import { authUsers, createD1Client, shareComments, submissionShares } from '@writebuddy/db-d1';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { makeAuthUser, makePngBytes, seedAuthUsers } from './admin-test-helpers';
import { FIXED_NOW } from './fixtures';
import { breakD1 } from './test-helpers';
import { clearUserTables, makeUserTestDeps } from './user-test-helpers';

const USER_ID = '0b9f3f0e-1c1f-4c55-9a51-0f6f5d3c2a11';
const OTHER_ID = '7d2a6c1b-88e4-4f0a-b1c9-3f4e5a6b7c8d';
const PUBLIC_URL = 'https://r2.example.com';

const app = createApp(
  makeUserTestDeps({ verifyAuthToken: async (token) => (token === 'tok' ? { sub: USER_ID } : null) }),
);

/** In-memory bucket that records puts and deletes. */
function makeBucket(options: { failDelete?: boolean } = {}) {
  const objects = new Map<string, string | undefined>();
  const deleted: string[] = [];
  const bucket = {
    put: async (key: string, _value: unknown, opts?: R2PutOptions) => {
      const meta = opts?.httpMetadata;
      objects.set(key, meta && 'contentType' in meta ? meta.contentType : undefined);
    },
    delete: async (key: string) => {
      if (options.failDelete) throw new Error('R2 down');
      deleted.push(key);
      objects.delete(key);
    },
  } as unknown as R2Bucket;
  return { bucket, objects, deleted };
}

function upload(file: File | null, overrides: Partial<WorkerEnv> = {}, token = 'tok') {
  const body = new FormData();
  if (file) body.set('file', file);
  return app.fetch(
    new Request('http://localhost:9201/user/avatar', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body,
    }),
    { ...(env as WorkerEnv), R2_PUBLIC_URL: PUBLIC_URL, ...overrides },
  );
}

const png = (type = 'image/png', extra = 0) => new File([makePngBytes(extra)], 'me.png', { type });

const storedUser = () =>
  createD1Client(env.DB, 'first-primary')
    .select()
    .from(authUsers)
    .where(eq(authUsers.id, USER_ID))
    .get();

async function setImage(image: string) {
  await createD1Client(env.DB, 'first-primary')
    .update(authUsers)
    .set({ image })
    .where(eq(authUsers.id, USER_ID));
}

const COMMENTED_AT = '2026-12-01T00:00:00.000Z';

/** Seeds comments by id; the image URL is a copy, as when a comment is posted. */
async function seedComments(
  rows: Array<{ id: string; by?: string; mode?: 'public' | 'anonymous'; avatarUrl: string | null }>,
) {
  const db = createD1Client(env.DB, 'first-primary');
  const times = { createdAt: COMMENTED_AT, updatedAt: COMMENTED_AT };
  await db.insert(submissionShares).values({
    id: 'share_1',
    shareToken: 'share_token_1',
    submissionId: 'submission_1',
    userId: OTHER_ID,
    ...times,
  });
  await db.insert(shareComments).values(
    rows.map(({ id, by = USER_ID, mode = 'public', avatarUrl }) => ({
      id,
      shareId: 'share_1',
      commenterUserId: by,
      identityMode: mode,
      avatarUrl,
      content: 'Nice essay',
      ...times,
    })),
  );
}

async function commentAvatars(): Promise<Record<string, string | null>> {
  const rows = await createD1Client(env.DB, 'first-primary').select().from(shareComments);
  expect(rows.every((row) => row.updatedAt === COMMENTED_AT)).toBe(true);
  return Object.fromEntries(rows.map((row) => [row.id, row.avatarUrl]));
}

describe('POST /user/avatar', () => {
  beforeEach(async () => {
    await clearUserTables(env.DB);
    await seedAuthUsers(env.DB, [{ ...makeAuthUser(USER_ID), image: null }]);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('stores the image, updates the profile and replaces only the previous upload', async () => {
    const { bucket, objects, deleted } = makeBucket();
    const first = await upload(png(), { R2_BUCKET: bucket });
    expect(first.status).toBe(200);
    const { imageUrl } = (await first.json()) as { imageUrl: string };
    expect(imageUrl).toMatch(new RegExp(`^${PUBLIC_URL}/avatars/${USER_ID}/[0-9a-f-]{36}\\.png$`));
    expect(await storedUser()).toMatchObject({
      image: imageUrl,
      updatedAt: new Date(FIXED_NOW).toISOString(),
    });
    expect([...objects.values()]).toEqual(['image/png']);
    expect(deleted).toEqual([]);

    const second = (await (await upload(png(), { R2_BUCKET: bucket })).json()) as { imageUrl: string };
    expect(deleted).toEqual([imageUrl.slice(PUBLIC_URL.length + 1)]);
    expect([...objects.keys()]).toEqual([second.imageUrl.slice(PUBLIC_URL.length + 1)]);
  });

  it('never deletes a Google image, another user’s file or a crafted path', async () => {
    const file = 'c0a8012e-5b7d-4e2f-8a3b-9d1e2f3a4b5c.png';
    for (const image of [
      'https://lh3.googleusercontent.com/a/photo',
      `${PUBLIC_URL}/avatars/${OTHER_ID}/${file}`,
      `${PUBLIC_URL}/avatars/${USER_ID}/../${OTHER_ID}/${file}`,
      `${PUBLIC_URL}/writing-questions/${file}`,
      `https://evil.example/avatars/${USER_ID}/${file}`,
    ]) {
      await setImage(image);
      const { bucket, deleted } = makeBucket();
      expect((await upload(png(), { R2_BUCKET: bucket })).status).toBe(200);
      expect(deleted).toEqual([]);
    }
  });

  it('rejects unauthenticated, missing, mislabelled, fake and oversized files', async () => {
    const { bucket, objects } = makeBucket();
    const r2 = { R2_BUCKET: bucket };
    const fake = new File(['<svg onload=alert(1)>'], 'x.png', { type: 'image/png' });

    expect((await upload(png(), r2, 'bad')).status).toBe(401);
    expect((await upload(null, r2)).status).toBe(400);
    expect((await upload(fake, r2)).status).toBe(400);
    expect((await upload(png('image/jpeg'), r2)).status).toBe(400);
    expect((await upload(new File([], 'x.png', { type: 'image/png' }), r2)).status).toBe(400);
    // Just over the file limit, then over the whole-request limit.
    expect((await upload(png('image/png', 10 * 1024 * 1024), r2)).status).toBe(413);
    expect((await upload(png('image/png', 11 * 1024 * 1024), r2)).status).toBe(413);
    expect(objects.size).toBe(0);
    expect((await storedUser())?.image).toBeNull();
  });

  it('answers 503 without storage', async () => {
    expect((await upload(png(), { R2_BUCKET: undefined })).status).toBe(503);
    const { bucket } = makeBucket();
    expect((await upload(png(), { R2_BUCKET: bucket, R2_PUBLIC_URL: '' })).status).toBe(503);
  });

  it('keeps the old profile and removes the new file when D1 fails', async () => {
    const { bucket, objects, deleted } = makeBucket();
    const DB = breakD1(env.DB, /^update "auth_users"/i);
    expect((await upload(png(), { R2_BUCKET: bucket, DB })).status).toBe(500);
    expect(objects.size).toBe(0);
    expect(deleted).toHaveLength(1);
    expect((await storedUser())?.image).toBeNull();
  });

  it('moves the user’s own public comments to the new image and nothing else', async () => {
    const { bucket, deleted } = makeBucket();
    const first = await upload(png(), { R2_BUCKET: bucket });
    const { imageUrl: oldUrl } = (await first.json()) as { imageUrl: string };
    const google = 'https://lh3.googleusercontent.com/a/photo';
    await seedComments([
      { id: 'mine', avatarUrl: oldUrl },
      { id: 'mine_other_image', avatarUrl: google },
      { id: 'mine_anonymous', mode: 'anonymous', avatarUrl: null },
      { id: 'someone_else', by: OTHER_ID, avatarUrl: oldUrl },
    ]);

    const second = await upload(png(), { R2_BUCKET: bucket });
    const { imageUrl: newUrl } = (await second.json()) as { imageUrl: string };
    expect(await commentAvatars()).toEqual({
      mine: newUrl,
      mine_other_image: google,
      mine_anonymous: null,
      someone_else: oldUrl,
    });
    expect(deleted).toEqual([oldUrl.slice(PUBLIC_URL.length + 1)]);
  });

  it('keeps the profile, the comments and the old file when the comments cannot be updated', async () => {
    const { bucket, objects } = makeBucket();
    const first = await upload(png(), { R2_BUCKET: bucket });
    const { imageUrl: oldUrl } = (await first.json()) as { imageUrl: string };
    await seedComments([{ id: 'mine', avatarUrl: oldUrl }]);

    // A trigger fails inside D1, so this also proves that the batch rolls back.
    await env.DB.prepare(
      `CREATE TRIGGER fail_comment_avatar BEFORE UPDATE ON share_comments
       BEGIN SELECT RAISE(ABORT, 'simulated outage'); END`,
    ).run();
    try {
      expect((await upload(png(), { R2_BUCKET: bucket })).status).toBe(500);
    } finally {
      await env.DB.prepare('DROP TRIGGER fail_comment_avatar').run();
    }
    expect((await storedUser())?.image).toBe(oldUrl);
    expect(await commentAvatars()).toEqual({ mine: oldUrl });
    expect([...objects.keys()]).toEqual([oldUrl.slice(PUBLIC_URL.length + 1)]);
  });

  it('succeeds even when the old file cannot be deleted', async () => {
    await upload(png(), { R2_BUCKET: makeBucket().bucket });
    const res = await upload(png(), { R2_BUCKET: makeBucket({ failDelete: true }).bucket });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { imageUrl: string }).imageUrl).toBe((await storedUser())?.image);
  });

  it('serves uploaded avatars from /media in local development only', async () => {
    const local = { LOCAL_DEV_MODE: 'true', R2_PUBLIC_URL: 'http://localhost:9201/media' };
    const res = await upload(png(), local);
    const { imageUrl } = (await res.json()) as { imageUrl: string };
    const media = (url: string, overrides: Partial<WorkerEnv>) =>
      app.fetch(new Request(url), { ...(env as WorkerEnv), ...overrides });

    const served = await media(imageUrl, local);
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/png');
    await served.arrayBuffer();
    expect((await media(imageUrl, { LOCAL_DEV_MODE: undefined })).status).toBe(404);
    for (const path of [`avatars/${USER_ID}/x.png`, 'avatars/a/b.png', `avatars/${USER_ID}/`]) {
      expect((await media(`http://localhost:9201/media/${path}`, local)).status).toBe(404);
    }
  });
});
