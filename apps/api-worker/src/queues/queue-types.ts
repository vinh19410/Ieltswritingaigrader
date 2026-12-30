export interface PaymentReceiptQueueMessage {
  type: 'payment.receipt';
  userId: string;
  orderId: string;
  orderCode: string;
  amount: number;
  tier: string;
  period: string;
}

export interface DiscordWelcomeQueueMessage {
  type: 'discord.welcome';
  content: string;
}

export interface OpsAlertQueueMessage {
  type: 'ops.alert';
  level: 'info' | 'warning' | 'error';
  title: string;
  details: string;
}

export interface TrackingRecomputeQueueMessage {
  type: 'tracking.recompute';
  userId: string;
}

export interface GradingCompletedQueueMessage {
  type: 'grading.completed';
  userId: string;
  mode: 'single' | 'full-test';
  sendKey: string;
  deepLinkSubmissionId: string;
  overallBand?: number;
  breakdown?: Array<{ label: string; band: number }>;
}

export interface AuthEmailQueueMessage {
  type: 'auth.email';
  kind: 'reset' | 'verify';
  to: string;
  /** One-time link: treat it as a credential and never log it. */
  url: string;
  expiresAt: string;
  /**
   * SHA-256 of `url`. Not read here: a rolled-back consumer uses it to deduplicate
   * the messages this version queued.
   */
  sendKey: string;
}

/** Cloudflare Queues holds a message back for 12 hours at most; a later reminder is passed on once more. */
export const LEARN_REMINDER_MAX_DELAY_SECONDS = 12 * 60 * 60;

export interface LearnReminderQueueMessage {
  type: 'learn.reminder';
  userId: string;
  /** Must still match `learn_reminders.remind_at`, or the learner has changed their mind. */
  remindAt: string;
}

export type EventsQueueMessage =
  | PaymentReceiptQueueMessage
  | DiscordWelcomeQueueMessage
  | OpsAlertQueueMessage
  | TrackingRecomputeQueueMessage
  | GradingCompletedQueueMessage
  | AuthEmailQueueMessage
  | LearnReminderQueueMessage;
