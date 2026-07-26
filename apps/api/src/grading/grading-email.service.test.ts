import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GRADING_EMAIL_DAILY_LIMIT, GradingEmailService } from './grading-email.service';

const OWNER_ID = 'owner-1';
const WEB_ORIGIN = 'https://app.writebuddy.vn';

interface CounterDoc {
  userId: string;
  dateKey: string;
  count: number;
  createdAt: Date;
}

interface SentLogDoc {
  userId: string;
  submissionId: string;
  status: 'pending' | 'sent';
  messageId: string | null;
  createdAt: Date;
}

function createFakeDb() {
  const counters = new Map<string, CounterDoc>();
  const sentLog = new Map<string, SentLogDoc>();

  const countersCollection = {
    async createIndex() {
      return 'userId_1_dateKey_1';
    },
    async findOne(query: { userId: string; dateKey: string }) {
      return counters.get(`${query.userId}:${query.dateKey}`) ?? null;
    },
    async findOneAndUpdate(
      filter: { userId: string; dateKey: string; count: { $lte: number } },
      update: { $inc: { count: number }; $setOnInsert: { createdAt: Date } },
    ) {
      const key = `${filter.userId}:${filter.dateKey}`;
      const existing = counters.get(key);
      const currentCount = existing?.count ?? 0;
      if (currentCount > filter.count.$lte) return null;
      const next: CounterDoc = {
        userId: filter.userId,
        dateKey: filter.dateKey,
        count: currentCount + update.$inc.count,
        createdAt: existing?.createdAt ?? update.$setOnInsert.createdAt,
      };
      counters.set(key, next);
      return next;
    },
    async updateOne(
      filter: { userId: string; dateKey: string; count?: { $gt: number } },
      update: { $inc: { count: number } },
    ) {
      const key = `${filter.userId}:${filter.dateKey}`;
      const existing = counters.get(key);
      if (!existing) return { matchedCount: 0, modifiedCount: 0 };
      if (filter.count?.$gt !== undefined && !(existing.count > filter.count.$gt)) {
        return { matchedCount: 0, modifiedCount: 0 };
      }
      counters.set(key, { ...existing, count: existing.count + update.$inc.count });
      return { matchedCount: 1, modifiedCount: 1 };
    },
  };

  const sentLogCollection = {
    async createIndex() {
      return 'userId_1_submissionId_1';
    },
    async findOne(query: { userId: string; submissionId: string }) {
      return sentLog.get(`${query.userId}:${query.submissionId}`) ?? null;
    },
    async insertOne(doc: SentLogDoc) {
      const key = `${doc.userId}:${doc.submissionId}`;
      if (sentLog.has(key)) {
        const duplicateKeyError = new Error('E11000 duplicate key error') as Error & { code: number };
        duplicateKeyError.code = 11000;
        throw duplicateKeyError;
      }
      sentLog.set(key, doc);
      return { acknowledged: true, insertedId: key };
    },
    async updateOne(
      query: { userId: string; submissionId: string },
      update: { $set: Partial<SentLogDoc> & { completedAt?: Date } },
    ) {
      const key = `${query.userId}:${query.submissionId}`;
      const existing = sentLog.get(key);
      if (!existing) return { matchedCount: 0, modifiedCount: 0 };
      sentLog.set(key, { ...existing, ...update.$set });
      return { matchedCount: 1, modifiedCount: 1 };
    },
    async deleteOne(query: { userId: string; submissionId: string; status?: string }) {
      const key = `${query.userId}:${query.submissionId}`;
      const existing = sentLog.get(key);
      if (!existing) return { deletedCount: 0 };
      if (query.status && existing.status !== query.status) return { deletedCount: 0 };
      sentLog.delete(key);
      return { deletedCount: 1 };
    },
  };

  return {
    counters,
    sentLog,
    db: {
      collection(name: string) {
        if (name === 'grading_email_daily_counters') return countersCollection;
        if (name === 'grading_email_sends') return sentLogCollection;
        throw new Error(`Unexpected collection requested: ${name}`);
      },
    },
  };
}

function createFakeNotification(overrides: { verifiedEmail?: string | null; sendError?: Error } = {}) {
  const sendGradingReportCalls: Array<{ to: string; mode: string; overallBand?: number; resultUrl: string; breakdown?: unknown }> = [];
  return {
    sendGradingReportCalls,
    async getVerifiedPrimaryEmail() {
      return overrides.verifiedEmail === undefined ? 'owner@example.com' : overrides.verifiedEmail;
    },
    async sendGradingReport(input: { to: string; mode: string; overallBand?: number; resultUrl: string; breakdown?: unknown }) {
      sendGradingReportCalls.push(input);
      if (overrides.sendError) throw overrides.sendError;
      return { messageId: 'resend-message-1' };
    },
  };
}

function buildService(options: {
  enabled?: boolean;
  verifiedEmail?: string | null;
  sendError?: Error;
  origin?: string | undefined;
} = {}) {
  const { db, counters, sentLog } = createFakeDb();
  const notification = createFakeNotification({ verifiedEmail: options.verifiedEmail, sendError: options.sendError });
  const userSettings = {
    async getSettings() {
      return {
        targetBand: null,
        currentBand: null,
        onboardingCompleted: false,
        emailGradingPdf: options.enabled ?? true,
      };
    },
  };
  const config = {
    get(key: string) {
      return key === 'WEB_APP_ORIGIN' ? ('origin' in options ? options.origin : WEB_ORIGIN) : undefined;
    },
  };
  const service = new GradingEmailService(db as never, notification as never, userSettings as never, config as never);
  return { service, notification, counters, sentLog };
}

function autoSendInput(overrides: Partial<Parameters<GradingEmailService['autoSendAfterGrade']>[0]> = {}) {
  return {
    userId: OWNER_ID,
    sendKey: 'submission-1',
    deepLinkSubmissionId: 'submission-1',
    mode: 'single' as const,
    overallBand: 6.5,
    breakdown: [{ label: 'Task Response', band: 6.5 }],
    ...overrides,
  };
}

describe('GradingEmailService.autoSendAfterGrade', () => {
  it('sends one report with a deep-link CTA when enabled and email verified', async () => {
    const { service, notification } = buildService({ verifiedEmail: 'owner-verified@example.com' });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 1);
    const call = notification.sendGradingReportCalls[0];
    assert.equal(call.to, 'owner-verified@example.com');
    assert.equal(call.mode, 'single');
    assert.equal(call.overallBand, 6.5);
    assert.equal(call.resultUrl, 'https://app.writebuddy.vn/submissions/submission-1');
  });

  it('builds the deep-link from the deepLinkSubmissionId for a Full Test session send', async () => {
    const { service, notification } = buildService();

    await service.autoSendAfterGrade(autoSendInput({
      mode: 'full-test',
      sendKey: 'session-9',
      deepLinkSubmissionId: 'submission-task1',
    }));

    assert.equal(notification.sendGradingReportCalls[0].resultUrl, 'https://app.writebuddy.vn/submissions/submission-task1');
  });

  it('does not send when the setting is disabled', async () => {
    const { service, notification } = buildService({ enabled: false });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 0);
  });

  it('soft-skips when there is no verified primary email', async () => {
    const { service, notification } = buildService({ verifiedEmail: null });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 0);
  });

  it('skips (and does not throw) when WEB_APP_ORIGIN is not configured', async () => {
    const { service, notification } = buildService({ origin: undefined });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 0);
  });

  it('strips a trailing slash from the configured origin', async () => {
    const { service, notification } = buildService({ origin: 'https://app.writebuddy.vn/' });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls[0].resultUrl, 'https://app.writebuddy.vn/submissions/submission-1');
  });

  it('is idempotent for a repeated sendKey and reserves only one daily slot', async () => {
    const { service, notification, counters } = buildService();

    await service.autoSendAfterGrade(autoSendInput());
    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 1);
    assert.equal(counters.get(`${OWNER_ID}:${new Date().toISOString().slice(0, 10)}`)?.count, 1);
  });

  it('never sends more than the daily cap across distinct sendKeys', async () => {
    const { service, notification } = buildService();

    for (let i = 0; i < GRADING_EMAIL_DAILY_LIMIT + 2; i++) {
      await service.autoSendAfterGrade(autoSendInput({ sendKey: `submission-${i}`, deepLinkSubmissionId: `submission-${i}` }));
    }

    assert.equal(notification.sendGradingReportCalls.length, GRADING_EMAIL_DAILY_LIMIT);
  });

  it('does not send a second time when a concurrent request already holds the pending lock', async () => {
    const { service, notification, sentLog } = buildService();
    sentLog.set(`${OWNER_ID}:submission-1`, {
      userId: OWNER_ID,
      submissionId: 'submission-1',
      status: 'pending',
      messageId: null,
      createdAt: new Date(),
    });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 0);
  });

  it('never throws and releases the lock when Resend fails, so a retry can succeed', async () => {
    const { service, notification, sentLog } = buildService({ sendError: new Error('Resend down') });

    await service.autoSendAfterGrade(autoSendInput());

    // Pending lock released so the submission can be retried later.
    assert.equal(sentLog.get(`${OWNER_ID}:submission-1`), undefined);
    assert.equal(notification.sendGradingReportCalls.length, 1);
  });

  it('rolls back the claimed daily slot when Resend fails', async () => {
    const { service, counters } = buildService({ sendError: new Error('Resend down') });

    await service.autoSendAfterGrade(autoSendInput());

    // The failed send must not consume the day's quota.
    assert.equal(counters.get(`${OWNER_ID}:${new Date().toISOString().slice(0, 10)}`)?.count, 0);
  });

  it('reclaims a stale pending lock left by a crashed prior send and retries', async () => {
    const { service, notification, sentLog } = buildService();
    sentLog.set(`${OWNER_ID}:submission-1`, {
      userId: OWNER_ID,
      submissionId: 'submission-1',
      status: 'pending',
      messageId: null,
      createdAt: new Date(Date.now() - 30 * 60 * 1000),
    });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 1);
    assert.equal(sentLog.get(`${OWNER_ID}:submission-1`)?.status, 'sent');
  });

  it('skips when WEB_APP_ORIGIN is not an https URL', async () => {
    const { service, notification } = buildService({ origin: 'http://app.writebuddy.vn' });

    await service.autoSendAfterGrade(autoSendInput());

    assert.equal(notification.sendGradingReportCalls.length, 0);
  });
});
