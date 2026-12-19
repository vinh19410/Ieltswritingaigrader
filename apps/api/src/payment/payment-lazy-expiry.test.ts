import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObjectId } from 'mongodb';
import { PaymentService } from './payment.service';

function makeService(collections: Record<string, Record<string, unknown>>) {
  const activations: unknown[] = [];
  const published: unknown[] = [];
  const db = {
    collection(name: string) {
      const col = collections[name];
      if (!col) throw new Error(`Unexpected collection: ${name}`);
      return col;
    },
  };
  const configService = {
    get: (_key: string, def: string) => def,
  };
  const eventService = {
    async publishOrderCompleted(orderId: string, userId: string) {
      published.push({ orderId, userId });
    },
  };
  const subscriptionService = {
    async activate(userId: string, tier: string, period: string) {
      activations.push({ userId, tier, period });
    },
  };
  const notificationService = {
    async sendPaymentReceipt() {},
  };

  const service = new PaymentService(
    db as never,
    configService as never,
    eventService as never,
    subscriptionService as never,
    notificationService as never,
  );

  return { service, activations, published };
}

describe('PaymentService pure-read lazy expiry & late VietQR safety', () => {
  it('returns expired on getOrder/getOrderStatus for past-due pending order with 0 DB writes', async () => {
    const orderId = new ObjectId();
    const expiredOrder = {
      _id: orderId,
      userId: 'user_1',
      status: 'pending',
      expiresAt: new Date(Date.now() - 60_000),
    };
    const { service } = makeService({
      orders: {
        async findOne() {
          return expiredOrder;
        },
        async updateOne() {
          throw new Error('Pure read must not write to DB');
        },
        async updateMany() {
          throw new Error('Pure read must not write to DB');
        },
      },
    });

    const detail = await service.getOrder('user_1', orderId.toHexString());
    const status = await service.getOrderStatus(orderId.toHexString());

    assert.deepEqual(detail, { status: 'expired', completedAt: undefined });
    assert.equal(status, 'expired');
  });

  it('keeps pending status when expiresAt is in the future and preserves completed orders', async () => {
    const pendingId = new ObjectId();
    const completedAt = new Date('2026-12-19T12:00:00.000Z');
    const completedId = new ObjectId();
    const docs = new Map<string, Record<string, unknown>>([
      [
        pendingId.toHexString(),
        {
          _id: pendingId,
          userId: 'user_1',
          status: 'pending',
          expiresAt: new Date(Date.now() + 10 * 60_000),
        },
      ],
      [
        completedId.toHexString(),
        {
          _id: completedId,
          userId: 'user_1',
          status: 'completed',
          expiresAt: new Date(Date.now() - 60_000),
          completedAt,
        },
      ],
    ]);

    const { service } = makeService({
      orders: {
        async findOne(filter: { _id: ObjectId }) {
          return docs.get(filter._id.toHexString()) ?? null;
        },
      },
    });

    assert.equal((await service.getOrder('user_1', pendingId.toHexString())).status, 'pending');
    assert.equal(await service.getOrderStatus(pendingId.toHexString()), 'pending');
    assert.deepEqual(await service.getOrder('user_1', completedId.toHexString()), {
      status: 'completed',
      completedAt: completedAt.toISOString(),
    });
    assert.equal(await service.getOrderStatus(new ObjectId().toHexString()), 'expired');
  });

  it('handleWebhook still activates late VietQR transfers without filtering on expiresAt', async () => {
    const orderId = new ObjectId();
    let capturedOrderFilter: Record<string, unknown> | undefined;

    const { service, activations, published } = makeService({
      transactions: {
        async insertOne() {
          return { insertedId: new ObjectId() };
        },
        async updateOne() {
          return { modifiedCount: 1 };
        },
      },
      orders: {
        async findOneAndUpdate(filter: Record<string, unknown>) {
          capturedOrderFilter = filter;
          return {
            _id: orderId,
            userId: 'user_late',
            tier: 'premium',
            period: 'monthly',
            amount: 59000,
            orderCode: 'WBABCD2345',
            status: 'completed',
            expiresAt: new Date(Date.now() - 3_600_000),
          };
        },
      },
    });

    const res = await service.handleWebhook({
      id: 777,
      gateway: 'MBBank',
      transactionDate: '2026-12-19 16:00:00',
      accountNumber: '0123456789',
      content: 'Thanh toan WBABCD2345',
      transferType: 'in',
      transferAmount: 59000,
      referenceCode: 'FT263530777',
    });

    assert.deepEqual(res, { success: true });
    assert.ok(capturedOrderFilter);
    assert.equal('expiresAt' in capturedOrderFilter, false);
    assert.deepEqual(capturedOrderFilter, {
      orderCode: 'WBABCD2345',
      status: 'pending',
      amount: { $lte: 59000 },
    });
    assert.deepEqual(activations, [
      { userId: 'user_late', tier: 'premium', period: 'monthly' },
    ]);
    assert.deepEqual(published, [
      { orderId: orderId.toHexString(), userId: 'user_late' },
    ]);
  });
});
