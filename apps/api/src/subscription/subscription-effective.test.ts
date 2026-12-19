import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveEffectiveSubscriptionRecord } from './subscription-effective';
import { SubscriptionService } from './subscription.service';
import { QuotaController } from '../quota/quota.controller';

describe('resolveEffectiveSubscriptionRecord', () => {
  const now = new Date('2026-12-19T12:00:00.000Z');

  it('keeps active subscription when endDate is in the future', () => {
    const res = resolveEffectiveSubscriptionRecord(
      { tier: 'premium', status: 'active', endDate: new Date('2026-12-20T00:00:00.000Z') },
      now,
    );
    assert.deepEqual(res, {
      effectiveTier: 'premium',
      effectiveStatus: 'active',
      isExpired: false,
    });
  });

  it('downgrades active or cancelled subscription to free/expired when endDate <= now', () => {
    for (const status of ['active', 'cancelled']) {
      for (const endDate of [now, new Date('2026-12-18T23:59:59.000Z')]) {
        const res = resolveEffectiveSubscriptionRecord(
          { tier: 'premium', status, endDate },
          now,
        );
        assert.deepEqual(res, {
          effectiveTier: 'free',
          effectiveStatus: 'expired',
          isExpired: true,
        });
      }
    }
  });

  it('preserves cancelled subscription tier while endDate > now', () => {
    const res = resolveEffectiveSubscriptionRecord(
      { tier: 'premium', status: 'cancelled', endDate: '2026-12-25T00:00:00.000Z' },
      now,
    );
    assert.deepEqual(res, {
      effectiveTier: 'premium',
      effectiveStatus: 'cancelled',
      isExpired: false,
    });
  });

  it('maps already-expired persisted records to free tier regardless of stale tier value', () => {
    const res = resolveEffectiveSubscriptionRecord(
      { tier: 'premium', status: 'expired', endDate: new Date('2026-11-01T00:00:00.000Z') },
      now,
    );
    assert.deepEqual(res, {
      effectiveTier: 'free',
      effectiveStatus: 'expired',
      isExpired: true,
    });
  });
});

describe('SubscriptionService & QuotaController pure-read lazy expiry', () => {
  it('SubscriptionService removes startup onModuleInit scan and applies lazy expiry on getSubscription', async () => {
    const pastEnd = new Date(Date.now() - 60_000);
    const db = {
      collection(name: string) {
        assert.equal(name, 'subscriptions');
        return {
          async findOne() {
            return {
              userId: 'user_1',
              tier: 'premium',
              period: 'monthly',
              startDate: new Date(Date.now() - 31 * 86_400_000),
              endDate: pastEnd,
              autoRenew: true,
              status: 'active',
            };
          },
          async updateOne() {
            throw new Error('Pure read must not write');
          },
        };
      },
    };
    const service = new SubscriptionService(db as never);
    assert.equal('onModuleInit' in service, false);

    const sub = await service.getSubscription('user_1');
    assert.ok(sub);
    assert.equal(sub.tier, 'free');
    assert.equal(sub.status, 'expired');
  });

  it('QuotaController reads subscriptions first with lazy expiry and falls back to users.tier only when missing', async () => {
    const makeController = (
      subDoc: Record<string, unknown> | null,
      userDoc: Record<string, unknown> | null,
    ) => {
      const db = {
        collection(name: string) {
          if (name === 'subscriptions') return { async findOne() { return subDoc; } };
          if (name === 'users') return { async findOne() { return userDoc; } };
          if (name === 'user_daily_quotas') return { async findOne() { return { count: 2 }; } };
          throw new Error(`Unexpected collection ${name}`);
        },
      };
      const quotaService = {
        async getUsage() {
          return { used: 1, remaining: 2, total: 3, resetAt: new Date('2026-12-20T00:00:00.000Z') };
        },
      };
      const throttleConfigService = {
        async getConfig() {
          return { dailySoftCap: 50 };
        },
      };
      return new QuotaController(quotaService as never, throttleConfigService as never, db as never);
    };

    // Expired subscription overrides stale users.tier='premium' -> free quota (total 3)
    const expiredCtrl = makeController(
      { userId: 'u1', tier: 'premium', status: 'active', endDate: new Date(Date.now() - 10_000) },
      { clerkId: 'u1', tier: 'premium' },
    );
    assert.equal((await expiredCtrl.getQuota('u1')).total, 3);

    // Cancelled subscription still within endDate -> keeps premium soft cap (total 50)
    const cancelledCtrl = makeController(
      { userId: 'u2', tier: 'premium', status: 'cancelled', endDate: new Date(Date.now() + 60_000) },
      { clerkId: 'u2', tier: 'free' },
    );
    assert.equal((await cancelledCtrl.getQuota('u2')).total, 50);

    // No subscription doc -> falls back to users.tier
    const fallbackCtrl = makeController(null, { clerkId: 'u3', tier: 'student' });
    assert.equal((await fallbackCtrl.getQuota('u3')).total, 50);
  });

  it('toggleAutoRenew and cancel filter endDate > now and do not mutate expired records', async () => {
    const docs = [
      { userId: 'expired_user', status: 'active', autoRenew: true, endDate: new Date(Date.now() - 60_000) },
      { userId: 'active_user', status: 'active', autoRenew: true, endDate: new Date(Date.now() + 60_000) },
    ];
    const filters: Array<Record<string, unknown>> = [];
    const db = {
      collection(name: string) {
        assert.equal(name, 'subscriptions');
        return {
          async updateOne(filter: Record<string, unknown>, update: { $set: Record<string, unknown> }) {
            filters.push(filter);
            const gt = (filter.endDate as { $gt?: Date } | undefined)?.$gt;
            const match = docs.find(
              (d) => d.userId === filter.userId && d.status === filter.status && (!gt || d.endDate > gt),
            );
            if (match) Object.assign(match, update.$set);
          },
        };
      },
    };
    const service = new SubscriptionService(db as never);

    await service.toggleAutoRenew('expired_user', false);
    await service.cancel('expired_user');
    assert.equal(docs[0].status, 'active');
    assert.equal(docs[0].autoRenew, true);

    await service.toggleAutoRenew('active_user', false);
    assert.equal(docs[1].autoRenew, false);
    await service.cancel('active_user');
    assert.equal(docs[1].status, 'cancelled');

    assert.equal(filters.length, 4);
    for (const f of filters) {
      const gt = (f.endDate as { $gt?: unknown } | undefined)?.$gt;
      assert.ok(gt instanceof Date, 'Expected endDate: { $gt: Date } filter');
    }
  });
});
