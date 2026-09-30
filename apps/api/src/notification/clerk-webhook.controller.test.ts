import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { UnauthorizedException } from '@nestjs/common';
import { verifyWebhook } from '@clerk/backend/webhooks';
import {
  ClerkWebhookController,
  buildNewUserMessage,
  sanitizeNewUserField,
} from './clerk-webhook.controller';
import type { ClerkWebhookVerifier } from './clerk-webhook.controller';

const VALID_USER = {
  id: 'user_2abcDEF',
  first_name: 'Minh',
  last_name: 'Nguyen',
  username: null,
  email_addresses: [
    { id: 'email-1', email_address: 'minh@example.com' },
    { id: 'email-2', email_address: 'minh.work@example.com' },
  ],
  primary_email_address_id: 'email-1',
  created_at: 1760000000,
};

function createFakeService() {
  const calls: string[] = [];
  return {
    calls,
    service: {
      async sendDiscordMessage(content: string) {
        calls.push(content);
      },
    },
  };
}

function createFakeLogger() {
  const warnCalls: unknown[][] = [];
  const errorCalls: unknown[][] = [];
  const logCalls: unknown[][] = [];
  return {
    warnCalls,
    errorCalls,
    logCalls,
    logger: {
      warn: (...args: unknown[]) => warnCalls.push(args),
      error: (...args: unknown[]) => errorCalls.push(args),
      log: (...args: unknown[]) => logCalls.push(args),
    },
  };
}

/** Svix signing scheme: v1 = base64(HMAC-SHA256(base64decode(whsec_...), `${id}.${timestamp}.${body}`)). */
function signSvix(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const id = 'msg_test_123';
  const signature = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
  return {
    'svix-id': id,
    'svix-timestamp': String(timestamp),
    'svix-signature': `v1,${signature}`,
  };
}

function createController(verifier: ClerkWebhookVerifier) {
  const { calls, service } = createFakeService();
  const logs = createFakeLogger();
  const controller = new ClerkWebhookController(verifier, service as never);
  (controller as unknown as { logger: unknown }).logger = logs.logger;
  return { controller, calls, logs };
}

describe('ClerkWebhookController', () => {
  it('maps a verifier failure to UnauthorizedException (fail closed)', async () => {
    const { controller } = createController(async () => {
      throw new Error('no signature');
    });
    await assert.rejects(
      () => controller.handleClerkWebhook({ headers: {}, rawBody: Buffer.from('{}') } as never),
      UnauthorizedException,
    );
  });

  it('returns { received: true } without sending for non-user.created events', async () => {
    const { controller, calls } = createController(async () => ({
      type: 'user.updated',
      data: VALID_USER,
    }));
    const result = await controller.handleClerkWebhook({
      headers: {},
      rawBody: Buffer.from('{}'),
    } as never);
    assert.deepEqual(result, { received: true });
    assert.equal(calls.length, 0);
  });

  it('sends one Discord message for a valid user.created event', async () => {
    const { controller, calls } = createController(async () => ({
      type: 'user.created',
      data: VALID_USER,
    }));
    const result = await controller.handleClerkWebhook({
      headers: {},
      rawBody: Buffer.from('{}'),
    } as never);
    assert.deepEqual(result, { received: true });
    assert.equal(calls.length, 1);
    assert.match(calls[0], /^\[NEW USER\] WriteBuddy co nguoi dung moi dang ky/);
    assert.match(calls[0], /Email: minh@example\.com/);
    assert.match(calls[0], /Name: Minh Nguyen/);
    assert.match(calls[0], /Clerk ID: user_2abcDEF/);
  });

  it('returns { received: true } without sending when the payload fails the schema, and never logs the payload', async () => {
    const { controller, calls, logs } = createController(async () => ({
      type: 'user.created',
      data: { id: 'user_bad', unexpected: true },
    }));
    const result = await controller.handleClerkWebhook({
      headers: {},
      rawBody: Buffer.from('{}'),
    } as never);
    assert.deepEqual(result, { received: true });
    assert.equal(calls.length, 0);
    assert.equal(logs.errorCalls.length, 1);
    const logged = JSON.stringify(logs.errorCalls[0]);
    assert.match(logged, /user_bad/);
    // Field names in zod issue paths are fine; payload VALUES (PII) must never appear.
    assert.doesNotMatch(logged, /minh@example\.com|minh\.work@example\.com/);
  });

  it('integration: a real self-signed Svix payload passes the real verifier through the adapter', async () => {
    const secret = `whsec_${Buffer.from('integration-test-signing-secret').toString('base64')}`;
    const realVerifier: ClerkWebhookVerifier = (request) =>
      verifyWebhook(request, { signingSecret: secret });
    const { controller, calls } = createController(realVerifier);
    const body = JSON.stringify({ type: 'user.created', data: VALID_USER });
    const result = await controller.handleClerkWebhook({
      headers: signSvix(secret, body),
      rawBody: Buffer.from(body),
    } as never);
    assert.deepEqual(result, { received: true });
    assert.equal(calls.length, 1);
    assert.match(calls[0], /Clerk ID: user_2abcDEF/);
  });

  it('integration: a tampered body is rejected by the real verifier (401)', async () => {
    const secret = `whsec_${Buffer.from('integration-test-signing-secret').toString('base64')}`;
    const realVerifier: ClerkWebhookVerifier = (request) =>
      verifyWebhook(request, { signingSecret: secret });
    const signedBody = JSON.stringify({ type: 'user.created', data: VALID_USER });
    const sentBody = JSON.stringify({ type: 'user.created', data: { ...VALID_USER, id: 'user_evil' } });
    const { controller, calls } = createController(realVerifier);
    await assert.rejects(
      () =>
        controller.handleClerkWebhook({
          headers: signSvix(secret, signedBody),
          rawBody: Buffer.from(sentBody),
        } as never),
      UnauthorizedException,
    );
    assert.equal(calls.length, 0);
  });
});

describe('buildNewUserMessage', () => {
  it('prefers the primary email, falls back to the first email, then "khong ro"', () => {
    const withPrimary = buildNewUserMessage(VALID_USER);
    assert.match(withPrimary, /Email: minh@example\.com/);

    const secondaryOnly = buildNewUserMessage({
      ...VALID_USER,
      email_addresses: [...VALID_USER.email_addresses].reverse(),
      primary_email_address_id: null,
    });
    assert.match(secondaryOnly, /Email: minh\.work@example\.com/);

    const noEmail = buildNewUserMessage({ ...VALID_USER, email_addresses: [] });
    assert.match(noEmail, /Email: khong ro/);
  });

  it('prefers first+last name, then username, then "khong ro"', () => {
    assert.match(buildNewUserMessage(VALID_USER), /Name: Minh Nguyen/);
    assert.match(
      buildNewUserMessage({ ...VALID_USER, first_name: null, last_name: null }),
      /Name: khong ro/,
    );
    assert.match(
      buildNewUserMessage({
        ...VALID_USER,
        first_name: null,
        last_name: null,
        username: 'minhnguyen',
      }),
      /Name: minhnguyen/,
    );
  });
});

describe('sanitizeNewUserField', () => {
  it('collapses newlines and tabs so a hostile field cannot spoof extra lines', () => {
    const sanitized = sanitizeNewUserField('Minh\n[FAILURE] WriteBuddy API deploy that bai\n@everyone');
    assert.equal(sanitized.includes('\n'), false);
    assert.equal(sanitized.split(' ').length > 1, true);
    assert.equal(sanitized.startsWith('Minh'), true);
  });

  it('truncates to 64 characters', () => {
    const sanitized = sanitizeNewUserField('a'.repeat(300));
    assert.equal(sanitized.length, 64);
  });

  it('returns an empty string for null/undefined', () => {
    assert.equal(sanitizeNewUserField(null), '');
    assert.equal(sanitizeNewUserField(undefined), '');
  });
});
