import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TrackingStatsService } from './tracking-stats.service';

describe('TrackingStatsService', () => {
  it('reruns recompute when a grading event arrives during an in-flight recompute', async () => {
    const service = new TrackingStatsService({} as never, {} as never);
    let callCount = 0;
    let releaseFirstRun: (() => void) | undefined;

    service.recompute = async () => {
      callCount += 1;
      if (callCount === 1) {
        await new Promise<void>((resolve) => {
          releaseFirstRun = resolve;
        });
      }
    };

    const firstRun = service.handleGradingCompleted({ userId: 'user-1' });
    assert.equal(callCount, 1);

    await service.handleGradingCompleted({ userId: 'user-1' });
    assert.equal(callCount, 1);

    releaseFirstRun?.();
    await firstRun;

    assert.equal(callCount, 2);
  });
});
