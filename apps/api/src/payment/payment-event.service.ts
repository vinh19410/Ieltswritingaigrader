import { Injectable, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';

interface SseMessage {
  data: string;
}

type OrderListener = (message: string) => void;

@Injectable()
export class PaymentEventService {
  private readonly logger = new Logger(PaymentEventService.name);
  private readonly listeners = new Map<string, Set<OrderListener>>();

  async publishOrderCompleted(orderId: string, userId: string): Promise<void> {
    const message = JSON.stringify({
      event: 'payment_confirmed',
      orderId,
      userId,
    });
    const handlers = this.listeners.get(orderId);
    if (!handlers || handlers.size === 0) {
      this.logger.log(`No SSE listeners for order ${orderId}`);
      return;
    }
    for (const handler of [...handlers]) {
      handler(message);
    }
    this.logger.log(`Published payment_confirmed for order ${orderId}`);
  }

  subscribe(orderId: string, checkStatus: () => Promise<string>): Observable<SseMessage> {
    return new Observable((subscriber) => {
      let closed = false;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      let heartbeat: ReturnType<typeof setInterval> | undefined;
      let handler: OrderListener;

      const teardown = () => {
        if (closed) return;
        closed = true;
        if (timeout) clearTimeout(timeout);
        if (heartbeat) clearInterval(heartbeat);
        const set = this.listeners.get(orderId);
        if (set) {
          set.delete(handler);
          if (set.size === 0) {
            this.listeners.delete(orderId);
          }
        }
      };

      const emitTerminal = (payload: unknown) => {
        if (closed) return;
        subscriber.next({ data: JSON.stringify(payload) });
        subscriber.complete();
        teardown();
      };

      handler = (message: string) => {
        if (closed) return;
        subscriber.next({ data: message });
        subscriber.complete();
        teardown();
      };

      let set = this.listeners.get(orderId);
      if (!set) {
        set = new Set();
        this.listeners.set(orderId, set);
      }
      set.add(handler);

      // Auto-close after 16 min (order TTL 15min + buffer)
      timeout = setTimeout(() => {
        emitTerminal({ event: 'timeout' });
      }, 16 * 60 * 1000);

      // Re-check DB after subscribing to close race window
      checkStatus()
        .then((status) => {
          if (closed || status === 'pending') return;
          const event = status === 'completed' ? 'payment_confirmed' : status;
          emitTerminal({ event });
        })
        .catch((err: Error) => {
          this.logger.warn(`Order status recheck failed for ${orderId}: ${err.message}`);
        });

      // Heartbeat every 30s
      heartbeat = setInterval(() => {
        if (!closed) {
          subscriber.next({ data: '' });
        }
      }, 30_000);

      return () => {
        teardown();
      };
    });
  }
}
