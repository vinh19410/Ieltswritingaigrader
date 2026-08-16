import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ValidatedWritingGenerationError,
  runValidatedWritingGeneration,
} from './validated-writing-generation';

describe('runValidatedWritingGeneration', () => {
  it('allows one structural repair and awaits attempt telemetry', async () => {
    const calls: string[] = [];
    const telemetry: string[] = [];

    const result = await runValidatedWritingGeneration({
      callModel: async ({ attemptKind }) => {
        calls.push(attemptKind);
        return attemptKind === 'initial' ? 'invalid' : 'valid';
      },
      validate: (value) => value === 'valid'
        ? { ok: true as const, value }
        : { ok: false as const, issues: ['word_under_min'] },
      onAttempt: async (event) => {
        await Promise.resolve();
        telemetry.push(`${event.attemptKind}:${event.validationOutcome}`);
      },
    });

    assert.equal(result.value, 'valid');
    assert.deepEqual(calls, ['initial', 'repair']);
    assert.deepEqual(telemetry, ['initial:invalid', 'repair:valid']);
    assert.equal(result.providerRequests, 2);
  });

  it('does not retry provider errors and exposes paid-attempt state', async () => {
    let calls = 0;

    await assert.rejects(
      () => runValidatedWritingGeneration({
        callModel: async () => {
          calls += 1;
          throw new Error('provider unavailable');
        },
        validate: () => ({ ok: true as const, value: 'unused' }),
      }),
      (error: unknown) => {
        assert.ok(error instanceof ValidatedWritingGenerationError);
        assert.equal(error.providerStarted, true);
        assert.equal(error.providerRequests, 1);
        // The triggering provider error must survive the wrap so callers can
        // classify provider outages apart from validation rejections.
        assert.ok(error.providerError instanceof Error);
        assert.match((error.providerError as Error).message, /provider unavailable/);
        return true;
      },
    );

    assert.equal(calls, 1);
  });
});
