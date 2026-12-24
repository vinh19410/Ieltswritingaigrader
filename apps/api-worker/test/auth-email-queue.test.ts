import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { handleEventsQueueBatch } from '../src/queues/events-consumer';
import type { AuthEmailQueueMessage } from '../src/queues/queue-types';
import { makeMockBatch } from './payment-test-helpers';

const NOW = new Date('2026-12-24T08:00:00.000Z');
const LINK = 'http://localhost:9001/api/auth/reset-password/tok_abc?callbackURL=http%3A%2F%2Fx&a=1';

function makeMessage(overrides: Partial<AuthEmailQueueMessage> = {}): AuthEmailQueueMessage {
  return {
    type: 'auth.email',
    kind: 'reset',
    to: 'lan@example.com',
    name: '<b>Lan</b>',
    url: LINK,
    expiresAt: '2026-12-24T09:00:00.000Z',
    sendKey: 'a'.repeat(64),
    ...overrides,
  };
}

describe('auth.email queue messages', () => {
  const logs: string[] = [];

  beforeEach(() => {
    logs.length = 0;
    for (const level of ['info', 'warn', 'error', 'log'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logs.push(args.map(String).join(' '));
      });
    }
  });

  afterEach(() => vi.restoreAllMocks());

  async function run(
    message: AuthEmailQueueMessage,
    status = 200,
    envOverrides: Partial<WorkerEnv> = {},
  ) {
    const requests: Array<{ headers: Headers; body: Record<string, string> }> = [];
    const { batch, acked, retried } = makeMockBatch([message]);
    await handleEventsQueueBatch(
      batch,
      {
        ...(env as WorkerEnv),
        LOCAL_DEV_MODE: 'false',
        RESEND_API_KEY: 're_test',
        RESEND_FROM_EMAIL: '',
        ...envOverrides,
      },
      {
        now: () => NOW,
        fetchFn: async (_input, init) => {
          requests.push({
            headers: new Headers(init?.headers),
            body: JSON.parse(String(init?.body)) as Record<string, string>,
          });
          return Response.json({ id: 'mail_1' }, { status });
        },
      },
    );
    return { requests, acked, retried };
  }

  it('sends reset and verify mails with escaped content and an idempotency key', async () => {
    const reset = await run(makeMessage());
    expect(reset.acked).toEqual([0]);
    expect(reset.requests).toHaveLength(1);
    expect(reset.requests[0]?.headers.get('idempotency-key')).toContain('a'.repeat(64));
    expect(reset.requests[0]?.body).toMatchObject({
      from: 'noreply@writebuddy.io.vn',
      to: 'lan@example.com',
      subject: 'WriteBuddy — Đặt lại mật khẩu',
    });
    const html = reset.requests[0]?.body.html ?? '';
    expect(html).toContain('&lt;b&gt;Lan&lt;/b&gt;');
    expect(html).not.toContain('<b>Lan</b>');
    expect(html).toContain(`href="${LINK.replace(/&/g, '&amp;')}"`);

    const verify = await run(makeMessage({ kind: 'verify' }));
    expect(verify.requests[0]?.body.subject).toBe('WriteBuddy — Xác minh email');
  });

  it('drops expired or undated links without calling Resend', async () => {
    for (const expiresAt of [NOW.toISOString(), 'not-a-date']) {
      const { requests, acked } = await run(makeMessage({ expiresAt }));
      expect(requests).toHaveLength(0);
      expect(acked).toEqual([0]);
    }
  });

  it('retries transient failures, acks permanent ones and never logs the link or address', async () => {
    const transient = await run(makeMessage(), 503);
    expect(transient.retried).toEqual([0]);
    expect(transient.acked).toEqual([]);

    const permanent = await run(makeMessage(), 422);
    expect(permanent.acked).toEqual([0]);
    expect(permanent.retried).toEqual([]);

    const skipped = await run(makeMessage(), 200, { RESEND_API_KEY: '' });
    expect(skipped.requests).toHaveLength(0);

    expect(logs.length).toBeGreaterThan(0);
    expect(logs.join('\n')).not.toContain('tok_abc');
    expect(logs.join('\n')).not.toContain('lan@example.com');
  });

  it('prints the link only in local development without a Resend key', async () => {
    const local = await run(makeMessage(), 200, { LOCAL_DEV_MODE: 'true', RESEND_API_KEY: '' });
    expect(local.requests).toHaveLength(0);
    expect(logs.join('\n')).toContain(LINK);
    expect(logs.join('\n')).not.toContain('lan@example.com');
  });
});
