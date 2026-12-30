import { and, eq, isNull } from 'drizzle-orm';
import { learnReminders, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { learnReminderEmailTemplate } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import { resolveUserEmail } from '../services/auth-user-directory';
import { sendEmail } from '../services/email-client';
import { hasLearnedSince } from '../services/learn-reminder-service';
import type { WorkerDeps } from '../types';
import { resolveWebAppOrigin } from './grading-email-service';
import { LEARN_REMINDER_MAX_DELAY_SECONDS, type LearnReminderQueueMessage } from './queue-types';

/** A reminder for 20:00 is of no use at 2 a.m., which is where the slowest retry would put it. */
const MAX_LATENESS_MS = 2 * 60 * 60 * 1000;

/**
 * Sends the reminder a learner asked for, at most once.
 * - The row in D1 decides: a changed, cancelled or already claimed reminder is dropped.
 * - A message that arrives early goes back to the queue for the time that is left.
 * - Nothing is sent when the learner has finished a lesson or handed in a draft since asking.
 * - The row is claimed before sending and released on a transient failure, so that a message
 *   delivered twice does not become two emails.
 */
export async function handleLearnReminderMessage(
  db: WriteBuddyD1Db,
  msg: LearnReminderQueueMessage,
  env: WorkerEnv,
  now: Date,
  deps?: Pick<WorkerDeps, 'getUserEmail'>,
): Promise<void> {
  const isThisReminder = and(eq(learnReminders.userId, msg.userId), eq(learnReminders.remindAt, msg.remindAt));
  const [reminder] = await db.select().from(learnReminders).where(isThisReminder).limit(1);
  if (!reminder) return;

  const msLeft = Date.parse(msg.remindAt) - now.getTime();
  if (msLeft > 0) {
    if (!env.EVENTS_QUEUE) throw new Error('EVENTS_QUEUE is not bound');
    const delaySeconds = Math.min(LEARN_REMINDER_MAX_DELAY_SECONDS, Math.ceil(msLeft / 1000));
    await env.EVENTS_QUEUE.send(msg, { delaySeconds });
    return;
  }

  const origin = resolveWebAppOrigin(env);
  if (!origin) {
    console.error('[learn-reminder] No web origin is configured; reminder dropped');
    return;
  }
  if (-msLeft > MAX_LATENESS_MS) return;
  if (await hasLearnedSince(db, msg.userId, reminder.requestedAt)) return;

  const claimed = await db
    .update(learnReminders)
    .set({ remindAt: null, lastSentAt: toUtcIso24(now) })
    .where(isThisReminder)
    .returning({ userId: learnReminders.userId });
  if (!claimed[0]) return;

  // The learner may have picked another time while this one was being sent, so only an idle row is put back.
  const unclaim = (remindAt: string | null) =>
    db
      .update(learnReminders)
      .set({ remindAt, lastSentAt: reminder.lastSentAt })
      .where(and(eq(learnReminders.userId, msg.userId), isNull(learnReminders.remindAt)));

  try {
    const to = await (deps?.getUserEmail ?? resolveUserEmail)(msg.userId, env);
    if (!to) {
      await unclaim(null);
      return;
    }
    const result = await sendEmail({ to, ...learnReminderEmailTemplate({ learnUrl: `${origin}/learn` }) }, env);
    // Nothing went out, so it must not count towards the time between two reminders.
    if (result.status === 'skipped') await unclaim(null);
    // An address that refuses mail does count: trying it again soon would only hurt the sender.
    if (result.status === 'permanent_error') {
      console.error(`[learn-reminder] Permanent failure (code=${result.code}); acking`);
    }
  } catch (err) {
    await unclaim(msg.remindAt);
    throw err;
  }
}
