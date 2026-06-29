import { Injectable, Inject, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';

@Injectable()
export class ExpireOrdersScheduler {
  private readonly logger = new Logger(ExpireOrdersScheduler.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  @Cron('* * * * *')
  async expireOrders(): Promise<void> {
    try {
      const now = new Date();
      const result = await this.db.collection('orders').updateMany(
        { status: 'pending', expiresAt: { $lte: now } },
        { $set: { status: 'expired' } },
      );
      if (result.modifiedCount > 0) {
        this.logger.log(`Expired ${result.modifiedCount} orders`);
      }
    } catch (err) {
      this.logger.error('expireOrders failed', (err as Error).message);
    }
  }
}
