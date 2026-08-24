import 'reflect-metadata';
import assert from 'node:assert/strict';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, it } from 'node:test';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { TelemetryController } from './telemetry.controller';

const VALID_SUBMISSION_ID = '64b0f2a1c8d4e5f60718293a';

function createRequest(overrides: Partial<AuthenticatedRequest> = {}): AuthenticatedRequest {
  return {
    userId: 'user-1',
    headers: {},
    ...overrides,
  } as AuthenticatedRequest;
}

function createController() {
  const inserts: Array<Record<string, unknown>> = [];
  const service = {
    recordWaitEvent(event: Record<string, unknown>) {
      inserts.push(event);
    },
  };
  return {
    controller: new TelemetryController(service as never),
    inserts,
  };
}

describe('TelemetryController wait-event', () => {
  it('records a wait event with token userId and server createdAt', async () => {
    const { controller, inserts } = createController();
    const before = Date.now();

    const response = await controller.recordWaitEvent(
      { kind: 'grading', elapsedMs: 1200, submissionId: VALID_SUBMISSION_ID, phase: 'pending' },
      'user-1',
      createRequest(),
    );

    const after = Date.now();
    assert.equal(response, undefined);
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0]?.userId, 'user-1');
    assert.equal(inserts[0]?.kind, 'grading');
    assert.equal(inserts[0]?.elapsedMs, 1200);
    assert.equal(inserts[0]?.submissionId, VALID_SUBMISSION_ID);
    assert.equal(inserts[0]?.phase, 'pending');
    assert.ok(inserts[0]?.createdAt instanceof Date);
    const createdAt = (inserts[0]?.createdAt as Date).getTime();
    assert.ok(createdAt >= before && createdAt <= after);
  });

  it('ignores userId in the body and keeps the token userId', async () => {
    const { controller, inserts } = createController();

    await controller.recordWaitEvent(
      { kind: 'rewrite', elapsedMs: 10, userId: 'attacker' },
      'user-from-token',
      createRequest(),
    );

    assert.equal(inserts[0]?.userId, 'user-from-token');
  });

  it('parses a text/plain JSON body', async () => {
    const { controller, inserts } = createController();

    await controller.recordWaitEvent(
      JSON.stringify({ kind: 'full-test', elapsedMs: 40 }),
      'user-1',
      createRequest(),
    );

    assert.equal(inserts[0]?.kind, 'full-test');
    assert.equal(inserts[0]?.elapsedMs, 40);
  });

  it('rejects invalid payloads', async () => {
    const { controller, inserts } = createController();

    await assert.rejects(
      () => controller.recordWaitEvent({ kind: 'unknown', elapsedMs: 1 }, 'user-1', createRequest()),
      BadRequestException,
    );
    await assert.rejects(
      () => controller.recordWaitEvent({ kind: 'grading', elapsedMs: 600_001 }, 'user-1', createRequest()),
      BadRequestException,
    );
    await assert.rejects(
      () => controller.recordWaitEvent({ kind: 'grading', elapsedMs: 1, submissionId: 'not-an-object-id' }, 'user-1', createRequest()),
      BadRequestException,
    );
    assert.deepEqual(inserts, []);
  });

  it('rejects bodies larger than 2KB from content-length', async () => {
    const { controller, inserts } = createController();

    await assert.rejects(
      () => controller.recordWaitEvent(
        { kind: 'tab-hidden', elapsedMs: 1 },
        'user-1',
        createRequest({ headers: { 'content-length': '2049' } } as AuthenticatedRequest),
      ),
      PayloadTooLargeException,
    );
    assert.deepEqual(inserts, []);
  });

  it('rejects bodies larger than 2KB from serialized length', async () => {
    const { controller, inserts } = createController();
    const body = { kind: 'grading', elapsedMs: 1, phase: 'x'.repeat(2048) };

    await assert.rejects(
      () => controller.recordWaitEvent(body, 'user-1', createRequest()),
      PayloadTooLargeException,
    );
    assert.deepEqual(inserts, []);
  });
});
