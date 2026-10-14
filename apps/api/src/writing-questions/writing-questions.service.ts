import { Injectable, Inject } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import type { WritingQuestionResponse } from '@writebuddy/contracts';

const ALLOWED_TASKS = ['task1', 'task2'] as const;
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;
const PUBLIC_WRITING_QUESTION_STATUS = 'published';

interface WritingQuestionDoc {
  _id: unknown;
  task: string;
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  sourceUrl?: string;
  status?: string;
  tags: string[];
}

@Injectable()
export class WritingQuestionsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async findQuestions(params: {
    task?: string;
    type?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ items: WritingQuestionResponse[]; total: number }> {
    const limit = Math.min(Math.max(1, params.limit ?? DEFAULT_LIMIT), MAX_LIMIT);
    const offset = Math.max(0, params.offset ?? 0);

    const filter: Record<string, string> = {
      status: PUBLIC_WRITING_QUESTION_STATUS,
    };

    if (params.task && ALLOWED_TASKS.includes(params.task as typeof ALLOWED_TASKS[number])) {
      filter.task = params.task;
    }

    if (params.type) {
      filter.type = params.type;
    }

    const collection = this.db.collection('writing_questions');
    const projection = {
      _id: 1,
      task: 1,
      type: 1,
      title: 1,
      prompt: 1,
      imageUrl: 1,
      sourceUrl: 1,
      tags: 1,
    };

    // Newest first for the public /questions list. Importer batches share one
    // createdAt, so _id desc supplies the total order stable pagination needs.
    const [docs, total] = await Promise.all([
      collection
        .find(filter, { projection })
        .sort({ createdAt: -1, _id: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      collection.countDocuments(filter),
    ]);

    const items = docs.map((doc) => this.mapDocToResponse(doc as unknown as WritingQuestionDoc));

    return { items, total };
  }

  async findOneById(id: string): Promise<WritingQuestionResponse | null> {
    if (!ObjectId.isValid(id)) return null;

    const collection = this.db.collection('writing_questions');
    const doc = await collection.findOne(
      { _id: new ObjectId(id), status: PUBLIC_WRITING_QUESTION_STATUS },
      { projection: { _id: 1, task: 1, type: 1, title: 1, prompt: 1, imageUrl: 1, sourceUrl: 1, tags: 1 } },
    );

    if (!doc) return null;
    return this.mapDocToResponse(doc as unknown as WritingQuestionDoc);
  }

  private mapDocToResponse(doc: WritingQuestionDoc): WritingQuestionResponse {
    return {
      id: String(doc._id),
      task: doc.task as 'task1' | 'task2',
      type: doc.type,
      title: doc.title,
      prompt: doc.prompt,
      ...(doc.imageUrl && { imageUrl: doc.imageUrl }),
      ...(doc.sourceUrl && { sourceUrl: doc.sourceUrl }),
      tags: doc.tags ?? [],
    };
  }
}
