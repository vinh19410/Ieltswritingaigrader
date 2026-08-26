import { Injectable, Inject, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Db, ObjectId, type Filter, type WithId } from 'mongodb';
import type {
  AdminFeedbackItem,
  AdminFeedbackListResponse,
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  FeedbackContext,
  FeedbackStatus,
} from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';

export type FeedbackDocument = {
  userId: string;
  type: CreateFeedbackRequest['type'];
  message: string;
  allowContact: boolean;
  context: FeedbackContext;
  createdAt: Date;
  /** Legacy docs lack this field; dumped/hand-edited docs may carry null. Both read as 'pending'. */
  status?: FeedbackStatus | null;
  processedAt?: Date | null;
};

const FEEDBACK_NOT_FOUND = 'Feedback not found';

/**
 * One shared filter object for both find and countDocuments so total/totalPages
 * always match the listed rows. 'pending' also swallows legacy docs (missing or
 * null status) to agree with the mapper fallback in toAdminItem.
 */
function buildFeedbackFilter(status?: FeedbackStatus): Filter<FeedbackDocument> {
  if (status === 'pending') {
    return { $or: [{ status: 'pending' }, { status: { $exists: false } }, { status: null }] };
  }
  if (status === 'processed') {
    return { status: 'processed' };
  }
  return {};
}

function toAdminItem(row: WithId<FeedbackDocument>): AdminFeedbackItem {
  return {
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
    status: row.status ?? 'pending',
    processedAt: row.processedAt instanceof Date ? row.processedAt.toISOString() : null,
  };
}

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
      status: 'pending',
    };

    const result = await this.db.collection<FeedbackDocument>('feedback').insertOne(doc);
    return { id: result.insertedId.toString() };
  }

  async listForAdmin(
    page: number,
    limit: number,
    status?: FeedbackStatus,
  ): Promise<AdminFeedbackListResponse> {
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const skip = (safePage - 1) * safeLimit;
    const collection = this.db.collection<FeedbackDocument>('feedback');
    const filter = buildFeedbackFilter(status);

    const [total, rows] = await Promise.all([
      collection.countDocuments(filter),
      collection
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .toArray() as Promise<WithId<FeedbackDocument>[]>,
    ]);

    return {
      items: rows.map(toAdminItem),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
    };
  }

  async setStatusForAdmin(id: string, status: FeedbackStatus): Promise<AdminFeedbackItem> {
    if (!ObjectId.isValid(id)) throw new NotFoundException(FEEDBACK_NOT_FOUND);
    // The driver does not cast string -> ObjectId in filters; an unconverted id would never match.
    const objectId = new ObjectId(id);
    const updated = await this.db
      .collection<FeedbackDocument>('feedback')
      .findOneAndUpdate(
        { _id: objectId },
        { $set: { status, processedAt: status === 'processed' ? new Date() : null } },
        { returnDocument: 'after' },
      );
    if (!updated) throw new NotFoundException(FEEDBACK_NOT_FOUND);
    return toAdminItem(updated);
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
