import {
  authUsers,
  createD1Client,
  orders,
  subscriptions,
  transactions,
  users,
} from '@writebuddy/db-d1';
import type { SepayWebhookPayload } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../src/env';
import type { EventsQueueMessage } from '../src/queues/queue-types';

export const SEPAY_TEST_KEY = 'sepay-test-secret-key';

export function sepayHeaders(key = SEPAY_TEST_KEY): Record<string, string> {
  return {
    authorization: `Apikey ${key}`,
    'content-type': 'application/json',
  };
}

export function makeSepayPayload(
  overrides: Partial<SepayWebhookPayload> = {},
): SepayWebhookPayload {
  return {
    id: 9001,
    gateway: 'Vietcombank',
    transactionDate: '2026-12-20 15:30:00',
    accountNumber: '0123456789',
    subAccount: null,
    content: 'CK WBABCD2345 thanh toan',
    transferType: 'in',
    transferAmount: 59000,
    referenceCode: 'FT263540001',
    ...overrides,
  };
}

export function makeMockQueue() {
  const sent: EventsQueueMessage[] = [];
  const queue = {
    send: async (msg: EventsQueueMessage) => {
      sent.push(msg);
    },
    sendBatch: async (msgs: Iterable<MessageSendRequest<EventsQueueMessage>>) => {
      for (const m of msgs) sent.push(m.body);
    },
  } as unknown as Queue<EventsQueueMessage>;
  return { sent, queue };
}

export function makeMockBatch(bodies: EventsQueueMessage[]) {
  const acked: number[] = [];
  const retried: number[] = [];
  const retryDelays: Array<number | undefined> = [];
  const messages = bodies.map((body, idx) => ({
    id: `msg_${idx}`,
    timestamp: new Date('2026-12-20T08:30:00.000Z'),
    body,
    attempts: 1,
    ack: () => {
      acked.push(idx);
    },
    retry: (options?: QueueRetryOptions) => {
      retried.push(idx);
      retryDelays.push(options?.delaySeconds);
    },
  })) as unknown as Message<EventsQueueMessage>[];

  const batch = {
    queue: 'writebuddy-events-staging',
    messages,
    ackAll: () => {
      for (let i = 0; i < bodies.length; i++) acked.push(i);
    },
    retryAll: () => {
      for (let i = 0; i < bodies.length; i++) retried.push(i);
    },
  } as unknown as MessageBatch<EventsQueueMessage>;

  return { batch, acked, retried, retryDelays };
}

export async function clearPaymentTables(dbBinding: D1Database) {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.delete(transactions);
  await db.delete(orders);
  await db.delete(subscriptions);
  await db.delete(authUsers);
  await db.delete(users);
}

export function makePaymentEnv(
  baseEnv: WorkerEnv,
  overrides: Partial<WorkerEnv> = {},
): WorkerEnv {
  return {
    ...baseEnv,
    SEPAY_WEBHOOK_KEY: SEPAY_TEST_KEY,
    SEPAY_BANK_CODE: 'VCB',
    SEPAY_ACCOUNT_NUMBER: '0123456789',
    ...overrides,
  };
}
