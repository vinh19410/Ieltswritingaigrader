import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';

@Injectable()
export class EmailLeadsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async upsert(email: string, source: string): Promise<{ success: true }> {
    const now = new Date();
    await this.db.collection('email_leads').updateOne(
      { email },
      {
        $set: { updatedAt: now },
        $setOnInsert: { email, createdAt: now, source },
        $addToSet: { sources: source },
        $inc: { submissionCount: 1 },
      },
      { upsert: true },
    );
    return { success: true };
  }
}
