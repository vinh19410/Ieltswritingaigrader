import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Db } from 'mongodb';
import { MONGO_DB } from '../../database/database.constants';

@Injectable()
@Processor('expire-orders')
export class ExpireOrdersProcessor extends WorkerHost {
  private readonly logger = new Logger(ExpireOrdersProcessor.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {
    super();
  }

  async process(_job: Job): Promise<void> {
    const now = new Date();
    const result = await this.db.collection('orders').updateMany(
      { status: 'pending', expiresAt: { $lte: now } },
      { $set: { status: 'expired' } },
    );
    if (result.modifiedCount > 0) {
      this.logger.log(`Expired ${result.modifiedCount} orders`);
    }
  }
}
