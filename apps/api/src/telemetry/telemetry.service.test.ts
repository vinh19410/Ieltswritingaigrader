import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TelemetryService } from './telemetry.service';

describe('TelemetryService', () => {
  it('inserts wait events without returning the Mongo id', async () => {
    const inserted: unknown[] = [];
    const db = {
      collection() {
        return {
          async insertOne(doc: unknown) {
            inserted.push(doc);
            return { insertedId: 'ignored' };
          },
        };
      },
    };
    const service = new TelemetryService(db as never);

    await service.recordWaitEvent({
      userId: 'user-1',
      kind: 'grading',
      elapsedMs: 12,
      createdAt: new Date('2026-08-24T00:00:00.000Z'),
    });

    assert.equal(inserted.length, 1);
  });

  it('swallows insert failures so wait telemetry stays best-effort', async () => {
    const db = {
      collection() {
        return {
          async insertOne() {
            throw new Error('mongo down');
          },
        };
      },
    };
    const service = new TelemetryService(db as never);

    await service.recordWaitEvent({
      userId: 'user-1',
      kind: 'tab-hidden',
      elapsedMs: 3,
      createdAt: new Date(),
    });
  });
});
