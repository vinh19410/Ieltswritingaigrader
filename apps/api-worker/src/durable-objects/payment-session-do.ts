import { DurableObject } from 'cloudflare:workers';
import type { WorkerEnv } from '../env';

const HEARTBEAT_INTERVAL_MS = 25_000;
const ALARM_TTL_MS = 16 * 60_000;
const PAID_CLEANUP_TTL_MS = 5 * 60_000;
const PAID_STORAGE_KEY = 'paid';

const SSE_HEADERS: Record<string, string> = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  Connection: 'keep-alive',
};

const encoder = new TextEncoder();

interface SseClient {
  controller: ReadableStreamDefaultController<Uint8Array>;
  heartbeat: ReturnType<typeof setInterval>;
  closed: boolean;
}

function encodeSseEvent(event: string): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify({ event })}\n\n`);
}

function encodeHeartbeat(): Uint8Array {
  return encoder.encode(': heartbeat\n\n');
}

/**
 * Durable Object coordinating real-time payment SSE listeners per `orderId`.
 * Ruling #3: `alarm()` is strictly UX-only (emits expired SSE event, closes
 * streams, cleans DO storage) and NEVER touches D1 or blocks SePay webhooks.
 */
export class PaymentSessionDO extends DurableObject<WorkerEnv> {
  private readonly clients = new Set<SseClient>();

  async fetch(_request: Request): Promise<Response> {
    const alreadyPaid = (await this.ctx.storage.get<boolean>(PAID_STORAGE_KEY)) === true;
    if (alreadyPaid) {
      const immediateStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encodeSseEvent('payment_confirmed'));
          controller.close();
        },
      });
      return new Response(immediateStream, { status: 200, headers: SSE_HEADERS });
    }

    const existingAlarm = await this.ctx.storage.getAlarm();
    if (existingAlarm === null) {
      await this.ctx.storage.setAlarm(Date.now() + ALARM_TTL_MS);
    }

    let registeredClient: SseClient | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const client: SseClient = {
          controller,
          closed: false,
          heartbeat: setInterval(() => {
            if (client.closed) return;
            try {
              controller.enqueue(encodeHeartbeat());
            } catch {
              this.closeClient(client);
            }
          }, HEARTBEAT_INTERVAL_MS),
        };
        registeredClient = client;
        this.clients.add(client);
      },
      cancel: () => {
        if (registeredClient) {
          this.closeClient(registeredClient);
          registeredClient = null;
        }
      },
    });

    return new Response(stream, { status: 200, headers: SSE_HEADERS });
  }

  /**
   * RPC invoked by SePay webhook after atomic `db.batch()` commits.
   * Persists a short paid flag, schedules 5-minute storage cleanup alarm,
   * pushes `payment_confirmed` to all open SSE streams, and closes streams.
   */
  async markPaid(): Promise<void> {
    await this.ctx.storage.put(PAID_STORAGE_KEY, true);
    await this.ctx.storage.setAlarm(Date.now() + PAID_CLEANUP_TTL_MS);
    this.broadcastAndClose('payment_confirmed');
  }

  /**
   * UX-only alarm (Binding Ruling #3):
   * - Unpaid 16m timeout: emits `expired`, closes SSE streams, wipes DO storage.
   * - Paid 5m cleanup: wipes DO storage silently without emitting `expired`.
   */
  async alarm(): Promise<void> {
    const paid = (await this.ctx.storage.get<boolean>(PAID_STORAGE_KEY)) === true;
    if (!paid) {
      this.broadcastAndClose('expired');
    }
    await this.ctx.storage.deleteAll();
  }

  private broadcastAndClose(event: string): void {
    const chunk = encodeSseEvent(event);
    for (const client of Array.from(this.clients)) {
      if (!client.closed) {
        try {
          client.controller.enqueue(chunk);
        } catch {
          // Stream already cancelled by peer; proceed to cleanup.
        }
      }
      this.closeClient(client);
    }
  }

  private closeClient(client: SseClient): void {
    if (client.closed) return;
    client.closed = true;
    clearInterval(client.heartbeat);
    this.clients.delete(client);
    try {
      client.controller.close();
    } catch {
      // Ignore if controller is already closed or cancelled.
    }
  }
}
