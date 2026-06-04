import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { Observable } from 'rxjs';

export const PAYMENT_REDIS = Symbol('PAYMENT_REDIS');

interface SseMessage {
  data: string;
}

@Injectable()
export class PaymentEventService implements OnModuleDestroy {
  private readonly logger = new Logger(PaymentEventService.name);
  private readonly publisher: Redis;
  private readonly redisUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.redisUrl = this.configService.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.publisher = new Redis(this.redisUrl);
  }

  async onModuleDestroy() {
    await this.publisher.quit();
  }

  async publishOrderCompleted(orderId: string, userId: string): Promise<void> {
    const message = JSON.stringify({
      event: 'payment_confirmed',
      orderId,
      userId,
    });
    await this.publisher.publish(`order:${orderId}`, message);
    this.logger.log(`Published payment_confirmed for order ${orderId}`);
  }

  subscribe(orderId: string, checkStatus: () => Promise<string>): Observable<SseMessage> {
    return new Observable((subscriber) => {
      const sub = new Redis(this.redisUrl);
      let closed = false;

      const cleanup = () => {
        if (closed) return;
        closed = true;
        sub.unsubscribe().catch(() => {});
        sub.disconnect();
      };

      sub.subscribe(`order:${orderId}`).catch((err) => {
        this.logger.error(`Redis subscribe error: ${err.message}`);
        subscriber.complete();
        cleanup();
      });

      sub.on('message', (_channel: string, message: string) => {
        subscriber.next({ data: message });
        subscriber.complete();
        cleanup();
      });

      // Auto-close after 16 min (order TTL 15min + buffer)
      const timeout = setTimeout(() => {
        subscriber.next({ data: JSON.stringify({ event: 'timeout' }) });
        subscriber.complete();
        cleanup();
      }, 16 * 60 * 1000);

      // Re-check DB after subscribing to close race window
      checkStatus().then((status) => {
        if (status !== 'pending') {
          subscriber.next({ data: JSON.stringify({ event: status }) });
          subscriber.complete();
          cleanup();
        }
      });

      // Heartbeat every 30s
      const heartbeat = setInterval(() => {
        if (!closed) {
          subscriber.next({ data: '' });
        }
      }, 30_000);

      return () => {
        clearTimeout(timeout);
        clearInterval(heartbeat);
        cleanup();
      };
    });
  }
}
