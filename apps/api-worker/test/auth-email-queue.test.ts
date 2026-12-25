import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerEnv } from '../src/env';
import { handleEventsQueueBatch } from '../src/queues/events-consumer';
import type { AuthEmailQueueMessage } from '../src/queues/queue-types';
import { fakeEmailBinding, sendError } from './email-test-helpers';
import { makeMockBatch } from './payment-test-helpers';

const NOW = new Date('2026-12-24T08:00:00.000Z');
const LINK = 'http://localhost:9001/api/auth/reset-password/tok_abc?callbackURL=http%3A%2F%2Fx&a=1';

function makeMessage(overrides: Partial<AuthEmailQueueMessage> = {}): AuthEmailQueueMessage {
  return {
    type: 'auth.email',
    kind: 'reset',
    to: 'lan@example.com',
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
    options: { fail?: () => Error; env?: Partial<WorkerEnv> } = {},
  ) {
    const { binding, sent } = fakeEmailBinding(options.fail);
    const { batch, acked, retried, retryDelays } = makeMockBatch([message]);
    await handleEventsQueueBatch(
      batch,
      {
        ...(env as WorkerEnv),
        LOCAL_DEV_MODE: 'false',
        EMAIL: binding,
        EMAIL_FROM: 'noreply@writebuddy.io.vn',
        ...options.env,
      },
      { now: () => NOW },
    );
    return { sent, acked, retried, retryDelays };
  }

  it('sends reset and verify mails with an escaped link', async () => {
    const reset = await run(makeMessage());
    expect(reset.acked).toEqual([0]);
    expect(reset.sent).toHaveLength(1);
    expect(reset.sent[0]).toMatchObject({
      from: 'noreply@writebuddy.io.vn',
      to: 'lan@example.com',
      subject: 'WriteBuddy — Đặt lại mật khẩu',
    });
    expect(reset.sent[0]?.html).toContain(`href="${LINK.replace(/&/g, '&amp;')}"`);

    const verify = await run(makeMessage({ kind: 'verify' }));
    expect(verify.sent[0]?.subject).toBe('WriteBuddy — Xác minh email');
    expect(verify.sent[0]?.html).toContain('Nếu bạn không đăng ký WriteBuddy, đừng bấm');
  });

  it('drops expired or undated links without sending', async () => {
    for (const expiresAt of [NOW.toISOString(), 'not-a-date']) {
      const { sent, acked } = await run(makeMessage({ expiresAt }));
      expect(sent).toHaveLength(0);
      expect(acked).toEqual([0]);
    }
  });

  it('retries transient failures, acks permanent ones and never logs the link or address', async () => {
    const transient = await run(makeMessage(), { fail: () => sendError('E_INTERNAL_SERVER_ERROR') });
    expect(transient.retried).toEqual([0]);
    expect(transient.retryDelays).toEqual([60]);
    expect(transient.acked).toEqual([]);

    const permanent = await run(makeMessage(), { fail: () => sendError('E_RECIPIENT_SUPPRESSED') });
    expect(permanent.acked).toEqual([0]);
    expect(permanent.retried).toEqual([]);

    const skipped = await run(makeMessage(), { env: { EMAIL_FROM: '' } });
    expect(skipped.sent).toHaveLength(0);
    expect(skipped.acked).toEqual([0]);

    expect(logs.length).toBeGreaterThan(0);
    expect(logs.join('\n')).not.toContain('tok_abc');
    expect(logs.join('\n')).not.toContain('lan@example.com');
  });

  it('prints a loopback link instead of sending it in local development', async () => {
    const local = await run(makeMessage(), { env: { LOCAL_DEV_MODE: 'true' } });
    expect(local.sent).toHaveLength(0);
    expect(local.acked).toEqual([0]);
    expect(logs.join('\n')).toContain(LINK);
    expect(logs.join('\n')).not.toContain('lan@example.com');
  });

  it('never prints a public link, even when a deployment sets LOCAL_DEV_MODE', async () => {
    const url = LINK.replace('http://localhost:9001', 'https://api.writebuddy.io.vn');
    const deployed = await run(makeMessage({ url }), { env: { LOCAL_DEV_MODE: 'true' } });
    expect(deployed.sent).toHaveLength(1);
    expect(logs.join('\n')).not.toContain('tok_abc');
  });
});
