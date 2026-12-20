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

export type EventsQueueMessage =
  | PaymentReceiptQueueMessage
  | DiscordWelcomeQueueMessage
  | OpsAlertQueueMessage
  | TrackingRecomputeQueueMessage;
