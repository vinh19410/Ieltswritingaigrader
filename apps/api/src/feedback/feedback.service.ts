import { Injectable, Inject, OnModuleInit } from '@nestjs/common';
import { Db, ObjectId, type WithId } from 'mongodb';
import type {
  AdminFeedbackListResponse,
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  FeedbackContext,
} from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';

export type FeedbackDocument = {
  userId: string;
  type: CreateFeedbackRequest['type'];
  message: string;
  allowContact: boolean;
  context: FeedbackContext;
  createdAt: Date;
};

@Injectable()
export class FeedbackService implements OnModuleInit {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async onModuleInit(): Promise<void> {
    await this.db.collection('feedback').createIndex({ createdAt: -1 });
  }

  async create(userId: string, data: CreateFeedbackRequest): Promise<CreateFeedbackResponse> {
    const now = new Date();
    const context = normalizeContext(data.context);
    const doc: FeedbackDocument = {
      userId,
      type: data.type,
      message: data.message,
      allowContact: data.allowContact ?? false,
      context,
      createdAt: now,
    };

    const result = await this.db.collection<FeedbackDocument>('feedback').insertOne(doc);
    return { id: result.insertedId.toString() };
  }

  async listForAdmin(page: number, limit: number): Promise<AdminFeedbackListResponse> {
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const skip = (safePage - 1) * safeLimit;
    const collection = this.db.collection<FeedbackDocument>('feedback');

    const [total, rows] = await Promise.all([
      collection.countDocuments({}),
      collection
        .find({})
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .toArray() as Promise<WithId<FeedbackDocument>[]>,
    ]);

    const items = rows.map((row) => ({
      id: row._id instanceof ObjectId ? row._id.toString() : String(row._id),
      userId: row.userId,
      type: row.type,
      message: row.message,
      allowContact: row.allowContact,
      context: row.context ?? {},
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : new Date(row.createdAt).toISOString(),
    }));

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
    };
  }
}

function normalizeContext(
  context: CreateFeedbackRequest['context'],
): FeedbackDocument['context'] {
  if (!context) return {};
  const out: FeedbackDocument['context'] = {};
  if (context.path) {
    // Never persist query/hash; only the path segment for operational context.
    const pathOnly = context.path.split(/[?#]/)[0]?.trim() ?? '';
    if (pathOnly) out.path = pathOnly.slice(0, 500);
  }
  if (context.locale) out.locale = context.locale;
  if (context.appVersion) out.appVersion = context.appVersion;
  if (context.screen) out.screen = context.screen;
  if (context.questionId) out.questionId = context.questionId;
  if (context.submissionId) out.submissionId = context.submissionId;
  if (context.fullTestSessionId) out.fullTestSessionId = context.fullTestSessionId;
  if (context.task1QuestionId) out.task1QuestionId = context.task1QuestionId;
  if (context.task2QuestionId) out.task2QuestionId = context.task2QuestionId;
  return out;
}
