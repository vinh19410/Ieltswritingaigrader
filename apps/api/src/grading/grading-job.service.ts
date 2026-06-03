import { Injectable, Inject } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { GradingRequest, GradingResponse } from '@writebuddy/contracts';

export interface GradingJob {
  _id: ObjectId;
  userId: string;
  request: GradingRequest;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  result?: GradingResponse;
  error?: string;
  createdAt: Date;
  processedAt?: Date;
}

@Injectable()
export class GradingJobService {
  private readonly collection;

  constructor(@Inject(MONGO_DB) private readonly db: Db) {
    this.collection = this.db.collection('grading_jobs');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndex({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
    await this.collection.createIndex({ userId: 1, _id: -1 });
  }

  async createJob(userId: string, request: GradingRequest): Promise<string> {
    const result = await this.collection.insertOne({
      userId,
      request,
      status: 'pending',
      createdAt: new Date(),
    });
    return result.insertedId.toHexString();
  }

  async markProcessing(jobId: string): Promise<void> {
    await this.collection.updateOne(
      { _id: new ObjectId(jobId) },
      { $set: { status: 'processing' } },
    );
  }

  async markCompleted(jobId: string, result: GradingResponse): Promise<void> {
    await this.collection.updateOne(
      { _id: new ObjectId(jobId) },
      { $set: { status: 'completed', result, processedAt: new Date() } },
    );
  }

  async markFailed(jobId: string, error: string): Promise<void> {
    await this.collection.updateOne(
      { _id: new ObjectId(jobId) },
      { $set: { status: 'failed', error, processedAt: new Date() } },
    );
  }

  async getJob(jobId: string, userId: string): Promise<GradingJob | null> {
    if (!ObjectId.isValid(jobId)) return null;
    const doc = await this.collection.findOne({
      _id: new ObjectId(jobId),
      userId,
    });
    return doc as unknown as GradingJob | null;
  }
}
