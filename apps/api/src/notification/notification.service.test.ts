import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { NotificationService } from './notification.service';

function createFakeConfigService() {
  return {
    get: <T>(key: string, defaultValue: T) =>
      (key === 'payment.resend.apiKey' ? 're_test_fake_key' as unknown as T : defaultValue),
    getOrThrow: <T>() => 'test-clerk-secret' as unknown as T,
  };
}

function createServiceWithDiscordUrl(discordWebhookUrl: string) {
  const fakeDb = { collection: () => ({}) };
  const config = {
    get: <T>(key: string, defaultValue: T) => {
      if (key === 'payment.resend.apiKey') return 're_test_fake_key' as unknown as T;
      if (key === 'discord.webhookUrl') return discordWebhookUrl as unknown as T;
      return defaultValue;
    },
    getOrThrow: <T>() => 'test-clerk-secret' as unknown as T,
  };
  const service = new NotificationService(fakeDb as never, config as never);
  const logCalls: unknown[][] = [];
  const errorCalls: unknown[][] = [];
  (service as unknown as { logger: unknown }).logger = {
    log: (...args: unknown[]) => logCalls.push(args),
    error: (...args: unknown[]) => errorCalls.push(args),
    warn: () => {},
  };
  return { service, logCalls, errorCalls };
}

function createService() {
  const fakeDb = { collection: () => ({}) };
  return new NotificationService(fakeDb as never, createFakeConfigService() as never);
}

describe('NotificationService.getVerifiedPrimaryEmail', () => {
  it('returns the primary email when Clerk reports it verified', async () => {
    const service = createService();
    (service as unknown as { clerkClient: unknown }).clerkClient = {
      users: {
        async getUser() {
          return {
            primaryEmailAddressId: 'email-1',
            emailAddresses: [
              { id: 'email-1', emailAddress: 'owner@example.com', verification: { status: 'verified' } },
              { id: 'email-2', emailAddress: 'secondary@example.com', verification: { status: 'verified' } },
            ],
          };
        },
      },
    };

    const email = await service.getVerifiedPrimaryEmail('user-1');
    assert.equal(email, 'owner@example.com');
  });

  it('fails closed (returns null) when the primary email is unverified', async () => {
    const service = createService();
    (service as unknown as { clerkClient: unknown }).clerkClient = {
      users: {
        async getUser() {
          return {
            primaryEmailAddressId: 'email-1',
            emailAddresses: [
              { id: 'email-1', emailAddress: 'owner@example.com', verification: { status: 'unverified' } },
            ],
          };
        },
      },
    };

    const email = await service.getVerifiedPrimaryEmail('user-1');
    assert.equal(email, null);
  });

  it('fails closed when Clerk has no matching primary email id', async () => {
    const service = createService();
    (service as unknown as { clerkClient: unknown }).clerkClient = {
      users: {
        async getUser() {
          return { primaryEmailAddressId: 'missing-id', emailAddresses: [] };
        },
      },
    };

    const email = await service.getVerifiedPrimaryEmail('user-1');
    assert.equal(email, null);
  });

  it('fails closed when the Clerk lookup throws', async () => {
    const service = createService();
    (service as unknown as { clerkClient: unknown }).clerkClient = {
      users: {
        async getUser() {
          throw new Error('Clerk API unreachable');
        },
      },
    };

    const email = await service.getVerifiedPrimaryEmail('user-1');
    assert.equal(email, null);
  });
});

describe('NotificationService.sendGradingReport', () => {
  it('rethrows instead of swallowing a Resend API error', async () => {
    const service = createService();
    (service as unknown as { resend: unknown }).resend = {
      emails: {
        async send() {
          return { data: null, error: { message: 'Invalid attachment' } };
        },
      },
    };

    await assert.rejects(
      () => service.sendGradingReport({
        to: 'owner@example.com',
        mode: 'single',
        exportedAtIso: new Date().toISOString(),
        resultUrl: 'https://app.writebuddy.vn/submissions/abc123',
      }),
      /Invalid attachment/,
    );
  });

  it('rethrows when Resend returns no message id', async () => {
    const service = createService();
    (service as unknown as { resend: unknown }).resend = {
      emails: {
        async send() {
          return { data: null, error: null };
        },
      },
    };

    await assert.rejects(
      () => service.sendGradingReport({
        to: 'owner@example.com',
        mode: 'single',
        exportedAtIso: new Date().toISOString(),
        resultUrl: 'https://app.writebuddy.vn/submissions/abc123',
      }),
    );
  });

  it('rejects a non-https result url before calling Resend', async () => {
    const service = createService();
    let called = false;
    (service as unknown as { resend: unknown }).resend = {
      emails: {
        async send() {
          called = true;
          return { data: { id: 'x' }, error: null };
        },
      },
    };

    await assert.rejects(
      () => service.sendGradingReport({
        to: 'owner@example.com',
        mode: 'single',
        exportedAtIso: new Date().toISOString(),
        resultUrl: 'http://insecure.example.com/submissions/abc',
      }),
      /https/,
    );
    assert.equal(called, false);
  });

  it('returns the Resend message id and links to the result without any attachment', async () => {
    const service = createService();
    const sendCalls: unknown[] = [];
    (service as unknown as { resend: unknown }).resend = {
      emails: {
        async send(input: unknown) {
          sendCalls.push(input);
          return { data: { id: 'resend-msg-123' }, error: null };
        },
      },
    };

    const result = await service.sendGradingReport({
      to: 'owner@example.com',
      mode: 'full-test',
      overallBand: 7,
      exportedAtIso: new Date().toISOString(),
      resultUrl: 'https://app.writebuddy.vn/submissions/abc123',
    });

    assert.deepEqual(result, { messageId: 'resend-msg-123' });
    assert.equal(sendCalls.length, 1);
    const call = sendCalls[0] as { to: string; html: string; attachments?: unknown };
    assert.equal(call.to, 'owner@example.com');
    assert.equal(call.attachments, undefined);
    assert.match(call.html, /https:\/\/app\.writebuddy\.vn\/submissions\/abc123/);
  });
});

describe('NotificationService.sendDiscordMessage', () => {
  it('skips the fetch with an info log when the webhook URL is unset', async () => {
    const { service, logCalls } = createServiceWithDiscordUrl('');
    const fetchMock = mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));

    try {
      await service.sendDiscordMessage('[NEW USER] test');
    } finally {
      fetchMock.mock.restore();
    }

    assert.equal(fetchMock.mock.callCount(), 0);
    assert.equal(logCalls.length, 1);
    assert.match(String(logCalls[0]), /skip/i);
  });

  it('POSTs { content, allowed_mentions: { parse: [] } } to the webhook URL', async () => {
    const { service, logCalls } = createServiceWithDiscordUrl('https://discord.com/api/webhooks/1/fake');
    const fetchMock = mock.method(
      globalThis,
      'fetch',
      async () => new Response(null, { status: 204 }),
    );

    try {
      await service.sendDiscordMessage('[NEW USER] test');
    } finally {
      fetchMock.mock.restore();
    }

    assert.equal(fetchMock.mock.callCount(), 1);
    const [url, init] = fetchMock.mock.calls[0].arguments as [
      string,
      { method: string; body: string; signal: AbortSignal },
    ];
    assert.equal(url, 'https://discord.com/api/webhooks/1/fake');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { content: '[NEW USER] test', allowed_mentions: { parse: [] } });
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(logCalls.length, 1);
  });

  it('logs the status code (never the URL) and still resolves when Discord answers non-2xx', async () => {
    const { service, errorCalls } = createServiceWithDiscordUrl('https://discord.com/api/webhooks/1/revoked');
    const fetchMock = mock.method(
      globalThis,
      'fetch',
      async () => new Response('{"message": "Unknown Webhook"}', { status: 404 }),
    );

    try {
      await service.sendDiscordMessage('[NEW USER] test');
    } finally {
      fetchMock.mock.restore();
    }

    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(errorCalls.length, 1);
    const logged = JSON.stringify(errorCalls[0]);
    assert.match(logged, /404/);
    assert.doesNotMatch(logged, /discord\.com/);
  });

  it('swallows a fetch rejection and logs an error', async () => {
    const { service, errorCalls } = createServiceWithDiscordUrl('https://discord.com/api/webhooks/1/fake');
    const fetchMock = mock.method(
      globalThis,
      'fetch',
      async () => {
        throw new Error('network down');
      },
    );

    try {
      await service.sendDiscordMessage('[NEW USER] test');
    } finally {
      fetchMock.mock.restore();
    }

    assert.equal(fetchMock.mock.callCount(), 1);
    assert.equal(errorCalls.length, 1);
    assert.match(JSON.stringify(errorCalls[0]), /Error/);
  });

  it('never logs the webhook token when fetch rejects with a message echoing the URL', async () => {
    const { service, errorCalls } = createServiceWithDiscordUrl('discord.com/api/webhooks/1/SECRETTOKEN');
    const fetchMock = mock.method(
      globalThis,
      'fetch',
      async () => {
        throw new TypeError('Failed to parse URL from discord.com/api/webhooks/1/SECRETTOKEN');
      },
    );

    try {
      await service.sendDiscordMessage('[NEW USER] test');
    } finally {
      fetchMock.mock.restore();
    }

    assert.equal(errorCalls.length, 1);
    const logged = JSON.stringify(errorCalls[0]);
    assert.match(logged, /TypeError/);
    assert.doesNotMatch(logged, /SECRETTOKEN|discord\.com/);
  });
});
