import { Inject, Injectable, Logger } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { WaitEventInput } from './wait-event.schema';

export type WaitEventDocument = WaitEventInput & {
  userId: string;
  createdAt: Date;
};

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async recordWaitEvent(event: WaitEventDocument): Promise<void> {
    try {
      await this.db.collection<WaitEventDocument>('telemetry_wait_events').insertOne(event);
    } catch (err) {
      this.logger.warn('Failed to insert wait event', err);
    }
  }
}
