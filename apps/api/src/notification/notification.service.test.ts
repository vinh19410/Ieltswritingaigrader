import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotificationService } from './notification.service';

function createFakeConfigService() {
  return {
    get: <T>(key: string, defaultValue: T) =>
      (key === 'payment.resend.apiKey' ? 're_test_fake_key' as unknown as T : defaultValue),
    getOrThrow: <T>() => 'test-clerk-secret' as unknown as T,
  };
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
