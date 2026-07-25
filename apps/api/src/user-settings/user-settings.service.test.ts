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
  it('defaults emailGradingPdf and emailGradingPdfPromptSeen to false when no settings doc exists', async () => {
    const db = createFakeDb(null);
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, false);
    assert.equal(settings.emailGradingPdfPromptSeen, false);
  });

  it('defaults existing users (doc predates the fields) to false rather than opting them in', async () => {
    const db = createFakeDb({ targetBand: 7, currentBand: 6, onboardingCompleted: true });
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, false);
    assert.equal(settings.emailGradingPdfPromptSeen, false);
  });

  it('reflects a previously persisted true value', async () => {
    const db = createFakeDb({ emailGradingPdf: true, emailGradingPdfPromptSeen: true });
    const service = new UserSettingsService(db as never);

    const settings = await service.getSettings(USER_ID);

    assert.equal(settings.emailGradingPdf, true);
    assert.equal(settings.emailGradingPdfPromptSeen, true);
  });
});

describe('UserSettingsService.updateSettings', () => {
  it('persists emailGradingPdf and emailGradingPdfPromptSeen independently of band fields', async () => {
    const db = createFakeDb(null);
    const service = new UserSettingsService(db as never);

    const updated = await service.updateSettings(USER_ID, { emailGradingPdf: true });
    assert.equal(updated.emailGradingPdf, true);
    assert.equal(updated.emailGradingPdfPromptSeen, false);

    const updated2 = await service.updateSettings(USER_ID, { emailGradingPdfPromptSeen: true });
    assert.equal(updated2.emailGradingPdf, true, 'prior true value survives an unrelated partial update');
    assert.equal(updated2.emailGradingPdfPromptSeen, true);
  });

  it('survives reload: settings persisted via updateSettings are read back by getSettings', async () => {
    const db = createFakeDb(null);
    const service = new UserSettingsService(db as never);

    await service.updateSettings(USER_ID, { emailGradingPdf: true, emailGradingPdfPromptSeen: true });
    const reloaded = await service.getSettings(USER_ID);

    assert.equal(reloaded.emailGradingPdf, true);
    assert.equal(reloaded.emailGradingPdfPromptSeen, true);
  });

  it('does not touch emailGradingPdf when only band fields are updated', async () => {
    const db = createFakeDb({ emailGradingPdf: true, emailGradingPdfPromptSeen: true });
    const service = new UserSettingsService(db as never);

    const updated = await service.updateSettings(USER_ID, { targetBand: 7 });

    assert.equal(updated.emailGradingPdf, true);
    assert.equal(updated.emailGradingPdfPromptSeen, true);
    assert.equal(updated.targetBand, 7);
  });
});
