import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { PaymentController } from './payment.controller';
import { PaymentModule } from './payment.module';

const VALID_PAYLOAD = {
  id: 9001,
  gateway: 'MBBank',
  transactionDate: '2026-12-19 10:00:00',
  accountNumber: '0123456789',
  content: 'WBABCD2345',
  transferType: 'in' as const,
  transferAmount: 59000,
  referenceCode: 'FT263530001',
};

function createController(webhookKey: string | undefined) {
  const calls: unknown[] = [];
  const paymentService = {
    async handleWebhook(payload: unknown) {
      calls.push(payload);
      return { success: true };
    },
  };
  const eventService = {};
  const configService = {
    get<T>(_key: string, defaultValue?: T): T {
      return (webhookKey ?? defaultValue) as T;
    },
  };
  const controller = new PaymentController(
    paymentService as never,
    eventService as never,
    configService as never,
  );
  return { controller, calls };
}

describe('PaymentController SePay webhook security', () => {
  it('fails closed with 401 when SEPAY_WEBHOOK_KEY is empty or whitespace', async () => {
    for (const key of [undefined, '', '   ']) {
      const { controller, calls } = createController(key);
      await assert.rejects(
        () => controller.handleSepayWebhook('Apikey ', VALID_PAYLOAD),
        (err: unknown) => err instanceof UnauthorizedException,
      );
      await assert.rejects(
        () => controller.handleSepayWebhook('Apikey anything', VALID_PAYLOAD),
        (err: unknown) => err instanceof UnauthorizedException,
      );
      assert.equal(calls.length, 0);
    }
  });

  it('rejects missing, malformed, or mismatched Authorization headers with 401', async () => {
    const { controller, calls } = createController('super-secret-sepay-key');
    const badHeaders: Array<string | undefined> = [
      undefined,
      '',
      'Bearer super-secret-sepay-key',
      'Apikey wrong',
      'Apikey super-secret-sepay-kex',
      'apikey super-secret-sepay-key',
    ];

    for (const auth of badHeaders) {
      await assert.rejects(
        () => controller.handleSepayWebhook(auth, VALID_PAYLOAD),
        (err: unknown) => err instanceof UnauthorizedException,
      );
    }
    assert.equal(calls.length, 0);
  });

  it('throws 400 BadRequest when auth succeeds but payload is invalid', async () => {
    const { controller, calls } = createController('super-secret-sepay-key');
    await assert.rejects(
      () =>
        controller.handleSepayWebhook('Apikey super-secret-sepay-key', {
          bad: true,
        }),
      (err: unknown) => err instanceof BadRequestException,
    );
    assert.equal(calls.length, 0);
  });

  it('accepts matching Apikey header and delegates validated payload', async () => {
    const { controller, calls } = createController('  super-secret-sepay-key  ');
    const result = await controller.handleSepayWebhook(
      'Apikey super-secret-sepay-key',
      VALID_PAYLOAD,
    );

    assert.deepEqual(result, { success: true });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], VALID_PAYLOAD);
  });

  it('registers only PaymentController in PaymentModule (legacy public webhook removed)', () => {
    const controllers = Reflect.getMetadata('controllers', PaymentModule) as unknown[];
    assert.deepEqual(controllers, [PaymentController]);
  });
});
