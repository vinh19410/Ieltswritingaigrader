import { Injectable, Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import type { CreateFeedbackRequest, CreateFeedbackResponse } from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';

export type FeedbackDocument = {
  userId: string;
  type: CreateFeedbackRequest['type'];
  message: string;
  allowContact: boolean;
  context: {
    path?: string;
    locale?: string;
    appVersion?: string;
  };
  createdAt: Date;
};

@Injectable()
export class FeedbackService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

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
  return out;
}
