import { and, eq, lt, sql } from 'drizzle-orm';
import {
  gradingEmailSends,
  toUtcIso24,
  userSettings,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import { gradingReportEmailTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { sendResendEmail } from '../services/resend-client';
import type { WorkerDeps } from '../types';
import { resolveClerkEmailDefault } from './payment-receipt-handler';
import type { GradingCompletedQueueMessage } from './queue-types';

export const GRADING_EMAIL_DAILY_LIMIT = 10;
export const PENDING_SEND_STALE_MS = 15 * 60 * 1000;
const DEFAULT_FROM_EMAIL = 'noreply@writebuddy.vn';

function resolveWebAppOrigin(env: WorkerEnv): string | null {
  const trimmed = (env.WEB_APP_ORIGIN?.trim() ?? '').replace(/\/+$/, '');
  return /^https:\/\//i.test(trimmed) ? trimmed : null;
}

async function releasePendingLock(db: WriteBuddyD1Db, userId: string, sendKey: string): Promise<void> {
  await db
    .delete(gradingEmailSends)
    .where(
      and(
        eq(gradingEmailSends.userId, userId),
        eq(gradingEmailSends.sendKey, sendKey),
        eq(gradingEmailSends.status, 'pending'),
      ),
    )
    .catch(() => undefined);
}

async function reserveDailyEmailSlot(db: WriteBuddyD1Db, userId: string, dateKey: string): Promise<boolean> {
  const rows = await db.all<{ count: number }>(
    sql`INSERT INTO grading_email_daily_counters (user_id, date_key, count)
        VALUES (${userId}, ${dateKey}, 1)
        ON CONFLICT (user_id, date_key) DO UPDATE
          SET count = grading_email_daily_counters.count + 1
          WHERE grading_email_daily_counters.count < ${GRADING_EMAIL_DAILY_LIMIT}
        RETURNING count`,
  );
  return rows.length > 0;
}

async function releaseDailyEmailSlot(db: WriteBuddyD1Db, userId: string, dateKey: string): Promise<void> {
  await db
    .run(
      sql`UPDATE grading_email_daily_counters
          SET count = MAX(0, count - 1)
          WHERE user_id = ${userId} AND date_key = ${dateKey}`,
    )
    .catch(() => undefined);
}

/**
 * Sends a grading report email once per `(userId, sendKey)`:
 * - Enforces `https://` `WEB_APP_ORIGIN` and `user_settings.email_grading_pdf !== 0`.
 * - Cleans stale `pending` locks (> 15m), claims atomic `onConflictDoNothing().returning()`.
 * - Enforces atomic `10`/day cap in `grading_email_daily_counters`.
 * - Sends via Resend with `Idempotency-Key: grading-email:${sendKey}`.
 * - Releases daily slot + pending lock and rethrows on transient errors for Queue retry.
 */
export async function sendGradingCompletedEmail(
  db: WriteBuddyD1Db,
  msg: GradingCompletedQueueMessage,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'getClerkUserEmail' | 'fetchFn' | 'now'>,
): Promise<'sent' | 'skipped'> {
  const origin = resolveWebAppOrigin(env);
  if (!origin) return 'skipped';

  const settingsRows = await db
    .select({ emailGradingPdf: userSettings.emailGradingPdf })
    .from(userSettings)
    .where(eq(userSettings.userId, msg.userId))
    .limit(1);
  if (settingsRows[0] && settingsRows[0].emailGradingPdf === 0) return 'skipped';

  const now = deps?.now ? deps.now() : new Date();
  const nowIso = toUtcIso24(now);
  const staleBeforeIso = toUtcIso24(new Date(now.getTime() - PENDING_SEND_STALE_MS));
  const dateKey = nowIso.slice(0, 10);

  await db
    .delete(gradingEmailSends)
    .where(
      and(
        eq(gradingEmailSends.userId, msg.userId),
        eq(gradingEmailSends.sendKey, msg.sendKey),
        eq(gradingEmailSends.status, 'pending'),
        lt(gradingEmailSends.createdAt, staleBeforeIso),
      ),
    );

  const locked = await db
    .insert(gradingEmailSends)
    .values({
      id: crypto.randomUUID(),
      userId: msg.userId,
      sendKey: msg.sendKey,
      status: 'pending',
      errorMessage: null,
      createdAt: nowIso,
    })
    .onConflictDoNothing({ target: [gradingEmailSends.userId, gradingEmailSends.sendKey] })
    .returning({ id: gradingEmailSends.id });
  if (!locked[0]) return 'skipped';

  const resolveEmail = deps?.getClerkUserEmail ?? resolveClerkEmailDefault;
  let recipient: string | null;
  try {
    recipient = await resolveEmail(msg.userId, env);
  } catch (err) {
    await releasePendingLock(db, msg.userId, msg.sendKey);
    throw err;
  }
  if (!recipient) {
    await releasePendingLock(db, msg.userId, msg.sendKey);
    return 'skipped';
  }

  if (!(await reserveDailyEmailSlot(db, msg.userId, dateKey))) {
    await releasePendingLock(db, msg.userId, msg.sendKey);
    return 'skipped';
  }

  const from = env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;
  const html = gradingReportEmailTemplate({
    mode: msg.mode,
    overallBand: msg.overallBand,
    exportedAtIso: nowIso,
    breakdown: msg.breakdown,
    resultUrl: `${origin}/submissions/${msg.deepLinkSubmissionId}`,
  });
  const subject =
    typeof msg.overallBand === 'number'
      ? `WriteBuddy — Báo cáo chấm điểm IELTS Writing (Band ${msg.overallBand.toFixed(1)})`
      : 'WriteBuddy — Báo cáo chấm điểm IELTS Writing';

  let sendResult;
  try {
    sendResult = await sendResendEmail(
      { from, to: recipient, subject, html, idempotencyKey: `grading-email:${msg.sendKey}` },
      env,
      deps?.fetchFn,
    );
  } catch (err) {
    await releaseDailyEmailSlot(db, msg.userId, dateKey);
    await releasePendingLock(db, msg.userId, msg.sendKey);
    throw err;
  }

  if (sendResult.status === 'skipped') {
    await releaseDailyEmailSlot(db, msg.userId, dateKey);
    await releasePendingLock(db, msg.userId, msg.sendKey);
    return 'skipped';
  }
  if (sendResult.status === 'permanent_error') {
    await db
      .update(gradingEmailSends)
      .set({ status: 'failed', errorMessage: `Resend HTTP ${sendResult.httpStatus}` })
      .where(eq(gradingEmailSends.id, locked[0].id));
    return 'skipped';
  }

  await db
    .update(gradingEmailSends)
    .set({ status: 'sent' })
    .where(eq(gradingEmailSends.id, locked[0].id));
  return 'sent';
}
