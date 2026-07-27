import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LeaderboardCacheService } from './leaderboard-cache.service';

describe('LeaderboardCacheService', () => {
  it('returns fresh hits as non-stale', async () => {
    const cache = new LeaderboardCacheService();
    await cache.set('lb:page', { rows: [1] });
    const hit = await cache.get<{ rows: number[] }>('lb:page');
    assert.deepEqual(hit?.data, { rows: [1] });
    assert.equal(hit?.isStale, false);
  });

  it('returns stale hits after fresh expiry and before stale expiry', async () => {
    const cache = new LeaderboardCacheService();
    await cache.set('lb:page', { rows: [2] });
    cache.forceExpireFresh('lb:page');
    const hit = await cache.get<{ rows: number[] }>('lb:page');
    assert.deepEqual(hit?.data, { rows: [2] });
    assert.equal(hit?.isStale, true);
  });

  it('misses after stale expiry', async () => {
    const cache = new LeaderboardCacheService();
    await cache.set('lb:page', { rows: [3] });
    cache.forceExpireAll('lb:page');
    const hit = await cache.get('lb:page');
    assert.equal(hit, null);
  });

  it('round-trips rank sentinel 0 without treating it as a miss', async () => {
    const cache = new LeaderboardCacheService();
    await cache.setUserRank('u1', 'overall', 'week', 'task2', 0);
    const rank = await cache.getUserRank('u1', 'overall', 'week', 'task2');
    assert.equal(rank, 0);
  });

  it('caches clerk identities', async () => {
    const cache = new LeaderboardCacheService();
    await cache.setCachedUsers(
      new Map([['u1', { displayName: 'Ada', avatarUrl: null }]]),
    );
    const user = await cache.getCachedUser('u1');
    assert.deepEqual(user, { displayName: 'Ada', avatarUrl: null });
  });
});
