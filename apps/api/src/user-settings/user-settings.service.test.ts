import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { UserSettingsService } from './user-settings.service';

const USER_ID = 'user-1';

function createFakeDb(seed: Record<string, unknown> | null = null) {
  const docs = new Map<string, Record<string, unknown>>();
  if (seed) docs.set(USER_ID, { userId: USER_ID, ...seed });

  return {
    docs,
    collection(name: string) {
      if (name !== 'user_settings') throw new Error(`Unexpected collection requested: ${name}`);
      return {
        async findOne(query: { userId: string }) {
          return docs.get(query.userId) ?? null;
        },
        async updateOne(
          query: { userId: string },
          update: { $set: Record<string, unknown> },
          _options: { upsert: boolean },
        ) {
          const existing = docs.get(query.userId) ?? { userId: query.userId };
          docs.set(query.userId, { ...existing, ...update.$set });
          return { acknowledged: true };
        },
      };
    },
  };
}

describe('UserSettingsService.getSettings', () => {
  it('defaults emailGradingPdf to true when no settings doc exists', async () => {
    const db = createFakeDb(null);
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, true);
  });

  it('defaults existing users (doc predates the field) to true', async () => {
    const db = createFakeDb({ targetBand: 7, currentBand: 6, onboardingCompleted: true });
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, true);
  });

  it('preserves a deliberately stored false (opt-out) rather than defaulting to true', async () => {
    const db = createFakeDb({ emailGradingPdf: false });
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, false);
  });

  it('reflects a previously persisted true value', async () => {
    const db = createFakeDb({ emailGradingPdf: true });
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, true);
  });
});

describe('UserSettingsService.updateSettings', () => {
  it('persists an explicit emailGradingPdf opt-out independently of band fields', async () => {
    const db = createFakeDb(null);
    const service = new UserSettingsService(db as never);

    const updated = await service.updateSettings(USER_ID, { emailGradingPdf: false });
    assert.equal(updated.emailGradingPdf, false);

    const updated2 = await service.updateSettings(USER_ID, { targetBand: 7 });
    assert.equal(updated2.emailGradingPdf, false, 'prior false value survives an unrelated partial update');
    assert.equal(updated2.targetBand, 7);
  });

  it('survives reload: settings persisted via updateSettings are read back by getSettings', async () => {
    const db = createFakeDb(null);
    const service = new UserSettingsService(db as never);

    await service.updateSettings(USER_ID, { emailGradingPdf: false });
    const reloaded = await service.getSettings(USER_ID);

    assert.equal(reloaded.emailGradingPdf, false);
  });
});
