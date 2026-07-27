import { Inject, Injectable, Logger } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';

export interface FullTestSession {
  id: string;
  userId: string;
  task1SubmissionId: string | null;
  task2SubmissionId: string | null;
  createdAt: Date;
}

export interface CreateFullTestSessionInput {
  userId: string;
  task1SubmissionId?: string | null;
  task2SubmissionId?: string | null;
}

/**
 * A Full Test report spans two independently graded essays. Persisting the pairing gives the
 * grading report email a stable session id to key idempotency on, and lets any later view rebuild
 * the pairing from Mongo alone without the browser's in-memory store.
 */
@Injectable()
export class FullTestSessionService {
  private readonly logger = new Logger(FullTestSessionService.name);
  private readonly sessions;

  constructor(@Inject(MONGO_DB) private readonly db: Db) {
    this.sessions = this.db.collection('full_test_sessions');
    void this.sessions
      .createIndex({ userId: 1, createdAt: -1 })
      .catch((err) => this.logger.warn('Failed to ensure full_test_sessions index', err));
  }

  /** Returns null when neither task was graded, since there would be nothing to pair. */
  async create(input: CreateFullTestSessionInput): Promise<string | null> {
    const task1SubmissionId = input.task1SubmissionId ?? null;
    const task2SubmissionId = input.task2SubmissionId ?? null;
    if (!task1SubmissionId && !task2SubmissionId) return null;

    const result = await this.sessions.insertOne({
      userId: input.userId,
      task1SubmissionId,
      task2SubmissionId,
      createdAt: new Date(),
    });

    return result.insertedId.toHexString();
  }

  /** Always scoped by userId so a guessed session id cannot leak another student's report. */
  async findOwned(userId: string, sessionId: string): Promise<FullTestSession | null> {
    if (!ObjectId.isValid(sessionId)) return null;

    const doc = await this.sessions.findOne({ _id: new ObjectId(sessionId), userId });
    if (!doc) return null;

    return {
      id: doc._id.toHexString(),
      userId: doc.userId,
      task1SubmissionId: doc.task1SubmissionId ?? null,
      task2SubmissionId: doc.task2SubmissionId ?? null,
      createdAt: doc.createdAt,
    };
  }
}
