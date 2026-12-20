import type { WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  buildTrackingStatsUpsert,
  computeUserTrackingStats,
  type ComputedTrackingStatsRow,
} from '../services/tracking-stream';
import type { EventsQueueMessage, TrackingRecomputeQueueMessage } from './queue-types';

type QueueMessage = Message<EventsQueueMessage>;

/**
 * Deduplicates `tracking.recompute` messages by `userId` within a batch,
 * streams each user's stats via keyset `LIMIT 200`, and persists ALL D1 writes
 * in a single atomic `db.batch()` (Binding Ruling #1).
 */
export async function handleTrackingRecomputeBatch(
  db: WriteBuddyD1Db,
  messages: QueueMessage[],
  now: Date = new Date(),
): Promise<void> {
  if (messages.length === 0) return;

  const grouped = new Map<string, QueueMessage[]>();
  for (const msg of messages) {
    const body = msg.body as TrackingRecomputeQueueMessage;
    if (typeof body.userId !== 'string' || body.userId.trim().length === 0) {
      msg.ack();
      continue;
    }
    const list = grouped.get(body.userId) ?? [];
    list.push(msg);
    grouped.set(body.userId, list);
  }

  const readyRows: ComputedTrackingStatsRow[] = [];
  const readyMessages: QueueMessage[] = [];

  for (const [userId, userMessages] of grouped) {
    try {
      const computed = await computeUserTrackingStats(db, userId, now);
      readyRows.push(computed);
      readyMessages.push(...userMessages);
    } catch (err) {
      console.error(
        `[tracking-handler] Failed streaming recompute for ${userId}:`,
        err instanceof Error ? err.message : String(err),
      );
      for (const msg of userMessages) msg.retry();
    }
  }

  if (readyRows.length === 0) return;

  const statements = readyRows.map((row) => buildTrackingStatsUpsert(db, row));
  try {
    await db.batch(
      statements as unknown as readonly [
        (typeof statements)[number],
        ...(typeof statements)[number][],
      ],
    );
    for (const msg of readyMessages) msg.ack();
  } catch (err) {
    console.error(
      '[tracking-handler] Failed batched D1 upsert:',
      err instanceof Error ? err.message : String(err),
    );
    for (const msg of readyMessages) msg.retry();
  }
}
