import assert from 'node:assert/strict';
import { PayloadTooLargeException } from '@nestjs/common';
import { describe, it } from 'node:test';
import { ReleaseReservedQuotaOnErrorFilter } from './release-reserved-quota-on-error.filter';

describe('ReleaseReservedQuotaOnErrorFilter', () => {
  it('releases a reserved quota slot and returns the original HTTP error', async () => {
    const request = {
      userId: 'user-1',
      quotaReservation: { reserved: true, cost: 1, dateKey: '2026-07-01' },
    };
    const response = createResponseStub();
    const quotaService = {
      releaseSlotsCalls: [] as Array<{ userId: string; cost: number; dateKey: string }>,
      async releaseSlots(userId: string, cost: number, dateKey: string) {
        this.releaseSlotsCalls.push({ userId, cost, dateKey });
      },
    };
    const filter = new ReleaseReservedQuotaOnErrorFilter(quotaService as never);

    await filter.catch(
      new PayloadTooLargeException({ ok: false, message: 'File too large' }),
      {
        switchToHttp: () => ({
          getRequest: () => request,
          getResponse: () => response,
        }),
      } as never,
    );

    assert.deepEqual(quotaService.releaseSlotsCalls, [{ userId: 'user-1', cost: 1, dateKey: '2026-07-01' }]);
    assert.equal(request.quotaReservation, undefined);
    assert.equal(response.statusCode, 413);
    assert.deepEqual(response.body, { ok: false, message: 'File too large' });
  });
});

function createResponseStub() {
  return {
    body: undefined as unknown,
    statusCode: 0,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
}
