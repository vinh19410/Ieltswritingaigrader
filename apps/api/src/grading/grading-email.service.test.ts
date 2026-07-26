import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import {
  GRADING_EMAIL_DAILY_LIMIT,
  GradingEmailRateLimitedException,
  GradingEmailService,
} from './grading-email.service';

const OWNER_ID = 'owner-1';
const PDF_BYTES = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from('rest of pdf bytes')]);

function createEssay(overrides: Partial<{ _id: ObjectId; userId: string }> = {}) {
  return { _id: overrides._id ?? new ObjectId(), userId: overrides.userId ?? OWNER_ID };
}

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

function createFakeDb(essay: { _id: ObjectId; userId: string } | null) {
  const counters = new Map<string, CounterDoc>();
  const sentLog = new Map<string, SentLogDoc>();

  const essaysCollection = {
    async findOne(query: { _id?: ObjectId; userId?: string }) {
      if (!essay) return null;
      return query._id?.equals(essay._id) && query.userId === essay.userId ? essay : null;
    },
  };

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
      _options: unknown,
    ) {
      const key = `${filter.userId}:${filter.dateKey}`;
      const existing = counters.get(key);
      const currentCount = existing?.count ?? 0;
      if (currentCount > filter.count.$lte) {
        return null;
      }
      const next: CounterDoc = {
        userId: filter.userId,
        dateKey: filter.dateKey,
        count: currentCount + update.$inc.count,
        createdAt: existing?.createdAt ?? update.$setOnInsert.createdAt,
      };
      counters.set(key, next);
      return next;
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
      return { acknowledged: true, insertedId: `${key}` };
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
        if (name === 'essays') return essaysCollection;
        if (name === 'grading_email_daily_counters') return countersCollection;
        if (name === 'grading_email_sends') return sentLogCollection;
        throw new Error(`Unexpected collection requested: ${name}`);
      },
    },
  };
}

function createFakeNotificationService(overrides: {
  verifiedEmail?: string | null;
  sendError?: Error;
} = {}) {
  const sendGradingReportCalls: unknown[] = [];
  return {
    sendGradingReportCalls,
    async getVerifiedPrimaryEmail() {
      return overrides.verifiedEmail === undefined ? 'owner@example.com' : overrides.verifiedEmail;
    },
    async sendGradingReport(input: unknown) {
      sendGradingReportCalls.push(input);
      if (overrides.sendError) throw overrides.sendError;
      return { messageId: 'resend-message-1' };
    },
  };
}

function createServerPdfStubs() {
  return {
    artifacts: {
      isEnabled: () => false,
      ensure: async (): Promise<{ status: 'pending' | 'ready' | 'failed'; publicUrl?: string }> => ({
        status: 'failed',
      }),
    },
    source: {
      buildDocument: async () => ({
        mode: 'single' as const,
        overallBand: 6.5,
        sections: [
          {
            taskKey: 'single' as const,
            taskLabel: 'Task 2',
            criteria: [
              {
                key: 'taskResponse',
                label: 'Task Response',
                band: 6.5,
                description: '',
                strengths: [],
                weaknesses: [],
                suggestions: [],
              },
            ],
            topErrors: [],
          },
        ],
      }),
    },
    sessions: {
      findOwned: async () => null,
    },
  };
}

function buildService(
  essay: { _id: ObjectId; userId: string } | null,
  notificationOverrides: { verifiedEmail?: string | null; sendError?: Error } = {},
) {
  const { db, counters, sentLog } = createFakeDb(essay);
  const notification = createFakeNotificationService(notificationOverrides);
  const stubs = createServerPdfStubs();
  const service = new GradingEmailService(
    db as never,
    notification as never,
    stubs.artifacts as never,
    stubs.source as never,
    stubs.sessions as never,
  );
  return { service, notification, counters, sentLog, stubs };
}

describe('GradingEmailService ownership and validation', () => {
  it('rejects a non-%PDF- magic byte payload', async () => {
    const essay = createEssay();
    const { service } = buildService(essay);

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: essay._id.toHexString(),
        pdfBuffer: Buffer.from('not a pdf'),
        mode: 'single',
      }),
      BadRequestException,
    );
  });

  it('rejects when the submission is not owned by the caller (non-owner)', async () => {
    const essay = createEssay({ userId: 'someone-else' });
    const { service } = buildService(essay);

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: essay._id.toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      }),
      NotFoundException,
    );
  });

  it('rejects an invalid or missing submission id', async () => {
    const { service } = buildService(null);

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: 'not-an-object-id',
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      }),
      NotFoundException,
    );
  });

  it('rejects when Clerk has no verified primary email (fail closed)', async () => {
    const essay = createEssay();
    const { service } = buildService(essay, { verifiedEmail: null });

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: essay._id.toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      }),
      UnprocessableEntityException,
    );
  });
});

describe('GradingEmailService daily rate limit', () => {
  it('allows up to the daily limit across distinct submissions then rejects the next with Retry-After seconds', async () => {
    // Distinct submissionIds per call: submission-level idempotency caps a single submission at
    // one send, so the daily cap must be exercised across different submissions owned by the user.
    const { db, counters } = createFakeDb(null);
    (db.collection('essays') as unknown as {
      findOne: (query: { _id?: ObjectId; userId?: string }) => Promise<{ _id: ObjectId; userId: string } | null>;
    }).findOne = async (query) => (query.userId === OWNER_ID ? { _id: query._id!, userId: OWNER_ID } : null);
    const notification = createFakeNotificationService();
    const stubs = createServerPdfStubs();
    const service = new GradingEmailService(
      db as never,
      notification as never,
      stubs.artifacts as never,
      stubs.source as never,
      stubs.sessions as never,
    );

    for (let i = 0; i < GRADING_EMAIL_DAILY_LIMIT; i++) {
      const result = await service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: new ObjectId().toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      });
      assert.equal(result.ok, true);
    }
    assert.equal(counters.get(`${OWNER_ID}:${new Date().toISOString().slice(0, 10)}`)?.count, GRADING_EMAIL_DAILY_LIMIT);

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: new ObjectId().toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      }),
      (err: unknown) => {
        assert.ok(err instanceof GradingEmailRateLimitedException);
        assert.ok(err.retryAfterSeconds > 0);
        return true;
      },
    );
  });

  it('scopes the daily counter per user so other users are unaffected', async () => {
    const { db } = createFakeDb(null);
    (db.collection('essays') as unknown as {
      findOne: (query: { _id?: ObjectId; userId?: string }) => Promise<{ _id: ObjectId; userId: string } | null>;
    }).findOne = async (query) =>
      query.userId ? { _id: query._id!, userId: query.userId } : null;
    const notification = createFakeNotificationService();
    const stubs = createServerPdfStubs();
    const service = new GradingEmailService(
      db as never,
      notification as never,
      stubs.artifacts as never,
      stubs.source as never,
      stubs.sessions as never,
    );

    for (let i = 0; i < GRADING_EMAIL_DAILY_LIMIT; i++) {
      await service.sendGradingPdfEmail({
        userId: 'user-a',
        submissionId: new ObjectId().toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      });
    }

    const resultForOtherUser = await service.sendGradingPdfEmail({
      userId: 'user-b',
      submissionId: new ObjectId().toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });
    assert.equal(resultForOtherUser.ok, true);
  });
});

describe('GradingEmailService Resend failures', () => {
  it('maps a Resend send failure to a 502 without swallowing the underlying error', async () => {
    const essay = createEssay();
    const { service, notification } = buildService(essay, { sendError: new Error('Resend API down') });

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: essay._id.toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      }),
      BadGatewayException,
    );
    assert.equal(notification.sendGradingReportCalls.length, 1);
  });

  it('sends the PDF as an attachment to the verified recipient on success', async () => {
    const essay = createEssay();
    const { service, notification } = buildService(essay, { verifiedEmail: 'owner-verified@example.com' });

    const result = await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId: essay._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'full-test',
      overallBand: 6.5,
    });

    assert.deepEqual(result, { ok: true, messageId: 'resend-message-1' });
    assert.equal(notification.sendGradingReportCalls.length, 1);
    const call = notification.sendGradingReportCalls[0] as {
      to: string;
      mode: string;
      overallBand?: number;
      breakdown?: unknown;
      attachment: { filename: string; content: Buffer };
    };
    assert.equal(call.to, 'owner-verified@example.com');
    assert.equal(call.mode, 'full-test');
    assert.equal(call.overallBand, 6.5);
    assert.equal(call.breakdown, undefined);
    assert.ok(call.attachment.filename.endsWith('.pdf'));
    assert.ok(call.attachment.content.equals(PDF_BYTES));
  });

  it('rebuilds criterion tiles for a single-essay attachment email', async () => {
    const essay = createEssay();
    const { service, notification } = buildService(essay, { verifiedEmail: 'owner-verified@example.com' });

    await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId: essay._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
      overallBand: 6.5,
    });

    const call = notification.sendGradingReportCalls[0] as {
      breakdown?: Array<{ label: string; band: number }>;
    };
    assert.deepEqual(call.breakdown, [{ label: 'Task Response', band: 6.5 }]);
  });
});

describe('GradingEmailService submission-level idempotency', () => {
  it('sends only once for a repeated {userId, submissionId} pair and returns the same messageId', async () => {
    const essay = createEssay();
    const { service, notification } = buildService(essay);

    const first = await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId: essay._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });
    const second = await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId: essay._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });

    assert.deepEqual(second, first);
    assert.equal(notification.sendGradingReportCalls.length, 1, 'Resend is only invoked once');
  });

  it('does not consume a daily quota slot on the duplicate (idempotent) request', async () => {
    const essay = createEssay();
    const { service, counters } = buildService(essay);

    await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId: essay._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });
    await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId: essay._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });

    const counter = counters.get(`${OWNER_ID}:${new Date().toISOString().slice(0, 10)}`);
    assert.equal(counter?.count, 1, 'only the first (non-duplicate) send reserved a daily slot');
  });

  it('short-circuits concurrent claims without a second Resend call', async () => {
    const essay = createEssay();
    const { service, notification, sentLog } = buildService(essay);
    const submissionId = essay._id.toHexString();

    // Simulate another request that already holds the pending lock.
    sentLog.set(`${OWNER_ID}:${submissionId}`, {
      userId: OWNER_ID,
      submissionId,
      status: 'pending',
      messageId: null,
      createdAt: new Date(),
    });

    const result = await service.sendGradingPdfEmail({
      userId: OWNER_ID,
      submissionId,
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });

    assert.equal(result.ok, true);
    assert.equal(result.messageId, 'pending');
    assert.equal(notification.sendGradingReportCalls.length, 0);
  });

  it('skips Clerk when the daily cap is already exhausted', async () => {
    const essay = createEssay();
    const { service, notification, counters } = buildService(essay);
    const dateKey = new Date().toISOString().slice(0, 10);
    counters.set(`${OWNER_ID}:${dateKey}`, {
      userId: OWNER_ID,
      dateKey,
      count: GRADING_EMAIL_DAILY_LIMIT,
      createdAt: new Date(),
    });

    let clerkCalls = 0;
    notification.getVerifiedPrimaryEmail = async () => {
      clerkCalls += 1;
      return 'owner@example.com';
    };

    await assert.rejects(
      () => service.sendGradingPdfEmail({
        userId: OWNER_ID,
        submissionId: essay._id.toHexString(),
        pdfBuffer: PDF_BYTES,
        mode: 'single',
      }),
      GradingEmailRateLimitedException,
    );
    assert.equal(clerkCalls, 0);
  });

  it('allows the same user to email two different submissions independently', async () => {
    const essayA = createEssay({ userId: 'user-a' });
    const { db } = createFakeDb(essayA);
    const notification = createFakeNotificationService();
    const stubs = createServerPdfStubs();
    const service = new GradingEmailService(
      db as never,
      notification as never,
      stubs.artifacts as never,
      stubs.source as never,
      stubs.sessions as never,
    );

    const resultA = await service.sendGradingPdfEmail({
      userId: 'user-a',
      submissionId: essayA._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });

    const essayB = createEssay({ userId: 'user-a' });
    (db.collection('essays') as unknown as { findOne: () => Promise<unknown> }).findOne = async () => essayB;

    const resultB = await service.sendGradingPdfEmail({
      userId: 'user-a',
      submissionId: essayB._id.toHexString(),
      pdfBuffer: PDF_BYTES,
      mode: 'single',
    });

    assert.equal(notification.sendGradingReportCalls.length, 2);
    assert.notEqual(resultA.messageId, undefined);
    assert.notEqual(resultB.messageId, undefined);
  });
});

describe('GradingEmailService server PDF report path', () => {
  it('rejects when server PDF is disabled', async () => {
    const essay = createEssay();
    const { service } = buildService(essay);

    await assert.rejects(
      () =>
        service.sendGradingReportEmail({
          userId: OWNER_ID,
          scope: { scopeType: 'submission', scopeId: essay._id.toHexString() },
        }),
      (err: BadRequestException) =>
        (err.getResponse() as { code?: string }).code === 'SERVER_PDF_DISABLED',
    );
  });

  it('ensures the PDF then emails a public link with no attachment', async () => {
    const essay = createEssay();
    const { service, notification, stubs } = buildService(essay, {
      verifiedEmail: 'owner-verified@example.com',
    });
    stubs.artifacts.isEnabled = () => true;
    stubs.artifacts.ensure = async () => ({
      status: 'ready' as const,
      publicUrl: 'https://pdf.example.com/grading-pdfs/a/b.pdf',
    });

    const result = await service.sendGradingReportEmail({
      userId: OWNER_ID,
      scope: { scopeType: 'submission', scopeId: essay._id.toHexString() },
    });

    assert.equal(result.ok, true);
    assert.equal(notification.sendGradingReportCalls.length, 1);
    const call = notification.sendGradingReportCalls[0] as {
      to: string;
      pdfUrl?: string;
      attachment?: unknown;
    };
    assert.equal(call.to, 'owner-verified@example.com');
    assert.equal(call.pdfUrl, 'https://pdf.example.com/grading-pdfs/a/b.pdf');
    assert.equal(call.attachment, undefined);
  });
});
