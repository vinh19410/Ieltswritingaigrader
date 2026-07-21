import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ThrottlerException } from '@nestjs/throttler';
import {
  SHARED_COMMENT_THROTTLE_LIMIT,
  SHARED_COMMENT_THROTTLE_TTL_MS,
  SharedCommentThrottleGuard,
} from './shared-comment-throttle.guard';

type StorageCall = [string, number, number, number, string];

function createContext(userId: string, ip: string) {
  const headers = new Map<string, number>();
  return {
    context: {
      switchToHttp: () => ({
        getRequest: () => ({ userId, ip }),
        getResponse: () => ({
          setHeader: (name: string, value: number) => headers.set(name, value),
        }),
      }),
    } as never,
    headers,
  };
}

function storageFor(
  result: {
    totalHits: number;
    timeToExpire: number;
    isBlocked: boolean;
    timeToBlockExpire: number;
  },
  calls: StorageCall[],
) {
  return {
    increment: async (...args: StorageCall) => {
      calls.push(args);
      return result;
    },
  };
}

describe('SharedCommentThrottleGuard', () => {
  it('keys all comment writes by authenticated user instead of request IP', async () => {
    const calls: StorageCall[] = [];
    const guard = new SharedCommentThrottleGuard(
      storageFor(
        { totalHits: 1, timeToExpire: 59_000, isBlocked: false, timeToBlockExpire: 0 },
        calls,
      ) as never,
    );
    const first = createContext('user-a', 'proxy-ip').context;
    const second = createContext('user-a', 'different-ip').context;
    const third = createContext('user-b', 'proxy-ip').context;

    await guard.canActivate(first);
    await guard.canActivate(second);
    await guard.canActivate(third);

    assert.equal(calls[0]?.[0], 'shared-comment-writes:user-a');
    assert.equal(calls[1]?.[0], calls[0]?.[0]);
    assert.equal(calls[2]?.[0], 'shared-comment-writes:user-b');
    assert.deepEqual(calls[0]?.slice(1), [
      SHARED_COMMENT_THROTTLE_TTL_MS,
      SHARED_COMMENT_THROTTLE_LIMIT,
      SHARED_COMMENT_THROTTLE_TTL_MS,
      'shared-comments',
    ]);
  });

  it('rejects a blocked user while preserving rate-limit headers', async () => {
    const calls: StorageCall[] = [];
    const guard = new SharedCommentThrottleGuard(
      storageFor(
        { totalHits: 11, timeToExpire: 42_000, isBlocked: true, timeToBlockExpire: 30_000 },
        calls,
      ) as never,
    );
    const { context, headers } = createContext('user-a', 'proxy-ip');

    await assert.rejects(() => guard.canActivate(context), ThrottlerException);
    assert.equal(headers.get('X-RateLimit-Remaining'), 0);
    assert.equal(headers.get('Retry-After'), 30_000);
  });
});
