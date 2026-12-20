import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1Client, leaderboardUserIdentities, users } from '@writebuddy/db-d1';
import { createApp } from '../src/index';
import { clearPaymentTables, makeMockQueue } from './payment-test-helpers';
import { spyD1WritesAndModes } from './user-test-helpers';

const RAW_SECRET = 'clerk-svix-integration-secret-32b';
const CLERK_SECRET = `whsec_${btoa(RAW_SECRET)}`;

const VALID_USER = {
  id: 'user_clerk_01',
  first_name: 'Minh\n@everyone',
  last_name: 'Nguyen`evil`',
  username: 'minhdev',
  image_url: 'https://img.clerk.com/u1.png',
  email_addresses: [
    { id: 'em_1', email_address: 'minh@example.com' },
    { id: 'em_2', email_address: 'alt@example.com' },
  ],
  primary_email_address_id: 'em_1',
  created_at: 1760000000000,
};

async function signSvixReal(secret: string, body: string, msgId = 'msg_real_svix_1'): Promise<Record<string, string>> {
  const ts = String(Math.floor(Date.now() / 1000));
  const keyBytes = Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (ch) => ch.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(`${msgId}.${ts}.${body}`));
  const sigBytes = new Uint8Array(sigBuf);
  let binary = '';
  for (let i = 0; i < sigBytes.length; i++) binary += String.fromCharCode(sigBytes[i]!);
  return {
    'content-type': 'application/json',
    'svix-id': msgId,
    'svix-timestamp': ts,
    'svix-signature': `v1,${btoa(binary)}`,
  };
}

describe('POST /clerk-webhook with REAL Svix HMAC-SHA256 + verifyWebhook(c.req.raw)', () => {
  beforeEach(async () => {
    await clearPaymentTables(env.DB);
  });

  it('verifies real Svix signature, batch-upserts users + leaderboard identity, and enqueues sanitized welcome', async () => {
    const { sent, queue } = makeMockQueue();
    const { modes, env: spiedEnv } = spyD1WritesAndModes(env);
    const cEnv = { ...spiedEnv, CLERK_WEBHOOK_SECRET: CLERK_SECRET, EVENTS_QUEUE: queue };
    const app = createApp(); // NO mock verifier — uses real @clerk/backend/webhooks verifyWebhook(c.req.raw)

    const body = JSON.stringify({ type: 'user.created', data: VALID_USER });
    const headers = await signSvixReal(CLERK_SECRET, body);

    const res = await app.request('/clerk-webhook', { method: 'POST', headers, body }, cEnv);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-d1-bookmark')).toBeNull();
    expect(await res.json()).toEqual({ received: true });

    const db = createD1Client(env.DB, 'first-primary');
    const [usr] = await db.select().from(users).where(eq(users.clerkId, 'user_clerk_01'));
    const [ident] = await db
      .select()
      .from(leaderboardUserIdentities)
      .where(eq(leaderboardUserIdentities.userId, 'user_clerk_01'));

    expect(usr?.tier).toBe('free');
    expect(ident?.avatarUrl).toBe('https://img.clerk.com/u1.png');

    expect(sent).toHaveLength(1);
    const msg = sent[0]!;
    expect(msg.type).toBe('discord.welcome');
    if (msg.type === 'discord.welcome') {
      expect(msg.content).toContain('Email: `minh@example.com`');
      expect(msg.content).toContain("Name: `Minh @everyone Nguyen'evil'`");
      expect(msg.content).not.toContain('Minh\n@everyone');
    }
    expect(modes.every((m) => m === 'first-primary')).toBe(true);
  });

  it('rejects 1-byte tampered payload, missing headers, or unset secret with 401 (fail closed)', async () => {
    const { sent, queue } = makeMockQueue();
    const cEnv = { ...env, CLERK_WEBHOOK_SECRET: CLERK_SECRET, EVENTS_QUEUE: queue };
    const app = createApp();

    const signedBody = JSON.stringify({ type: 'user.created', data: VALID_USER });
    const tamperedBody = signedBody.replace('user_clerk_01', 'user_clerk_02'); // 1-byte tamper
    const headers = await signSvixReal(CLERK_SECRET, signedBody);

    const tamperRes = await app.request('/clerk-webhook', { method: 'POST', headers, body: tamperedBody }, cEnv);
    expect(tamperRes.status).toBe(401);

    const missingHdr = await app.request(
      '/clerk-webhook',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: signedBody },
      cEnv,
    );
    expect(missingHdr.status).toBe(401);

    const unsetSecret = await app.request(
      '/clerk-webhook',
      { method: 'POST', headers, body: signedBody },
      { ...env, CLERK_WEBHOOK_SECRET: '', EVENTS_QUEUE: queue },
    );
    expect(unsetSecret.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('returns 200 without DB writes on non-user.created events and logs zero PII on schema failure', async () => {
    const { sent, queue } = makeMockQueue();
    const cEnv = { ...env, CLERK_WEBHOOK_SECRET: CLERK_SECRET, EVENTS_QUEUE: queue };
    const app = createApp();

    const updatedBody = JSON.stringify({ type: 'user.updated', data: VALID_USER });
    const updRes = await app.request(
      '/clerk-webhook',
      { method: 'POST', headers: await signSvixReal(CLERK_SECRET, updatedBody, 'msg_upd'), body: updatedBody },
      cEnv,
    );
    expect(updRes.status).toBe(200);
    expect(await updRes.json()).toEqual({ received: true });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const badBody = JSON.stringify({
        type: 'user.created',
        data: { id: 'user_bad_schema', secret_pii: 'pii-leak@example.com' },
      });
      const badRes = await app.request(
        '/clerk-webhook',
        { method: 'POST', headers: await signSvixReal(CLERK_SECRET, badBody, 'msg_bad'), body: badBody },
        cEnv,
      );
      expect(badRes.status).toBe(200);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      const logged = String(errorSpy.mock.calls[0]?.[0] ?? '');
      expect(logged).toContain('user_bad_schema');
      expect(logged).not.toContain('pii-leak@example.com');
    } finally {
      errorSpy.mockRestore();
    }

    const db = createD1Client(env.DB, 'first-primary');
    expect(await db.select().from(users)).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });
});
