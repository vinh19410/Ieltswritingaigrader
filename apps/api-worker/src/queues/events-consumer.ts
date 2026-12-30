import { createD1Client } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { sendDiscordWebhook } from '../services/discord-client';
import { EmailTransientError } from '../services/email-client';
import {
  buildTrackingStatsUpsert,
  computeUserTrackingStats,
} from '../services/tracking-stream';
import type { WorkerDeps } from '../types';
import { handleAuthEmailMessage } from './auth-email-handler';
import { sendGradingCompletedEmail } from './grading-email-service';
import { handleLearnReminderMessage } from './learn-reminder-handler';
import { handlePaymentReceiptMessage } from './payment-receipt-handler';
import type { EventsQueueMessage } from './queue-types';
import { handleTrackingRecomputeBatch } from './tracking-handler';

export async function handleEventsQueueBatch(
  batch: MessageBatch<EventsQueueMessage>,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'getUserEmail' | 'fetchFn' | 'now'>,
): Promise<void> {
  const db = createD1Client(env.DB, 'first-primary');
  const now = deps?.now ? deps.now() : new Date();

  const trackingMessages: Message<EventsQueueMessage>[] = [];
  const otherMessages: Message<EventsQueueMessage>[] = [];

  for (const msg of batch.messages) {
    if (msg.body && typeof msg.body === 'object' && msg.body.type === 'tracking.recompute') {
      trackingMessages.push(msg);
    } else {
      otherMessages.push(msg);
    }
  }

  if (trackingMessages.length > 0) {
    await handleTrackingRecomputeBatch(db, trackingMessages, now);
  }

  for (const msg of otherMessages) {
    const body = msg.body;
    if (!body || typeof body !== 'object' || typeof body.type !== 'string') {
      console.warn('[events-consumer] Dropping malformed queue message');
      msg.ack();
      continue;
    }

    try {
      switch (body.type) {
        case 'payment.receipt':
          await handlePaymentReceiptMessage(body, env, deps);
          msg.ack();
          break;
        case 'discord.welcome':
          await sendDiscordWebhook(body.content, env, deps?.fetchFn);
          msg.ack();
          break;
        case 'ops.alert':
          await sendDiscordWebhook(
            `[${body.level.toUpperCase()}] ${body.title}\n${body.details}`,
            env,
            deps?.fetchFn,
          );
          msg.ack();
          break;
        case 'grading.completed': {
          const stats = await computeUserTrackingStats(db, body.userId, now);
          await buildTrackingStatsUpsert(db, stats);
          await sendGradingCompletedEmail(db, body, env, deps);
          msg.ack();
          break;
        }
        case 'auth.email':
          await handleAuthEmailMessage(body, env, now);
          msg.ack();
          break;
        case 'learn.reminder':
          await handleLearnReminderMessage(db, body, env, now, deps);
          msg.ack();
          break;
        default:
          console.warn('[events-consumer] Unknown message type; acking');
          msg.ack();
          break;
      }
    } catch (err) {
      console.error(
        `[events-consumer] Transient failure for ${body.type}; retrying:`,
        err instanceof Error ? err.message : String(err),
      );
      msg.retry(
        err instanceof EmailTransientError ? { delaySeconds: err.retryDelaySeconds } : undefined,
      );
    }
  }
}
