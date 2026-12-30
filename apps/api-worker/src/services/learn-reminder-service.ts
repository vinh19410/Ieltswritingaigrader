import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import { LEARN_REMINDER_MAX_AHEAD_MS, LEARN_REMINDER_MIN_GAP_MS } from '@writebuddy/contracts';
import { learnReminders, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { LEARN_REMINDER_MAX_DELAY_SECONDS } from '../queues/queue-types';

/** Replaces any earlier reminder: a queued message for another time no longer matches and is dropped. */
export async function setLearnReminder(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  userId: string,
  remindAtInput: string,
  now: Date,
): Promise<string> {
  const target = new Date(remindAtInput);
  const aheadMs = target.getTime() - now.getTime();
  if (!(aheadMs > 0 && aheadMs <= LEARN_REMINDER_MAX_AHEAD_MS)) {
    throw new HTTPException(400, { message: 'The reminder must be within the next 48 hours' });
  }
  if (!env.EVENTS_QUEUE) throw new HTTPException(503, { message: 'Reminders are unavailable' });

  const remindAt = toUtcIso24(target);
  const [current] = await db.select().from(learnReminders).where(eq(learnReminders.userId, userId)).limit(1);
  // The same time again already has its message on the way.
  if (current?.remindAt === remindAt) return remindAt;
  if (current?.lastSentAt && target.getTime() - Date.parse(current.lastSentAt) < LEARN_REMINDER_MIN_GAP_MS) {
    throw new HTTPException(400, { message: 'A reminder was sent a short while ago' });
  }

  const requestedAt = toUtcIso24(now);
  await db
    .insert(learnReminders)
    .values({ userId, remindAt, requestedAt, lastSentAt: null })
    .onConflictDoUpdate({ target: learnReminders.userId, set: { remindAt, requestedAt } });
  try {
    await env.EVENTS_QUEUE.send(
      { type: 'learn.reminder', userId, remindAt },
      { delaySeconds: Math.min(LEARN_REMINDER_MAX_DELAY_SECONDS, Math.ceil(aheadMs / 1000)) },
    );
  } catch (err) {
    await cancelLearnReminder(db, userId);
    throw err;
  }
  return remindAt;
}

export async function cancelLearnReminder(db: WriteBuddyD1Db, userId: string): Promise<void> {
  await db.update(learnReminders).set({ remindAt: null }).where(eq(learnReminders.userId, userId));
}
