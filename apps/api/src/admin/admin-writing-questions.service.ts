import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import type {
  AdminWritingQuestionCreate,
  AdminWritingQuestionResponse,
  AdminWritingQuestionUpdate,
  AdminWritingQuestionsListQuery,
  AdminWritingQuestionsListResponse,
  WritingQuestionStatus,
} from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';
import type { WritingQuestionDocument } from '../writing-question-importer/build-writing-question-document';
import { createWritingQuestionContentHash } from '../writing-question-importer/create-writing-question-content-hash';
import { ensureWritingQuestionIndexes } from '../writing-question-importer/ensure-writing-question-indexes';
import type { NormalizedWritingQuestionRecord } from '../writing-question-importer/writing-question-import-schema';

const COLLECTION_NAME = 'writing_questions';
const ADMIN_SOURCE_NAME = 'admin';
const NOT_FOUND_MESSAGE = 'Writing question not found';

/** Fields that feed the dedupe content hash; changing any forces a hash recompute. */
const HASH_INPUT_FIELDS = [
  'task',
  'type',
  'title',
  'prompt',
  'imageUrl',
  'sourceUrl',
] as const;

interface AdminWritingQuestionDocument {
  _id: ObjectId;
  task: 'task1' | 'task2';
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  sourceUrl?: string;
  tags: string[];
  status: WritingQuestionStatus;
  difficulty?: string;
  sampleAnswer?: string;
  sourceName?: string;
  contentHash: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminWritingQuestionsBulkStatusResult {
  matchedCount: number;
}

@Injectable()
export class AdminWritingQuestionsService implements OnModuleInit {
  private readonly logger = new Logger(AdminWritingQuestionsService.name);

  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  /**
   * Ensure the `contentHash` unique index (and admin list indexes) exist before
   * any admin write. The importer also creates these, but admin writes must not
   * depend on an import having run first — otherwise duplicate content could be
   * inserted silently on a fresh DB. Idempotent and best-effort: an index
   * failure is logged, never crashes API boot.
   */
  async onModuleInit(): Promise<void> {
    try {
      await ensureWritingQuestionIndexes(
        this.db.collection<WritingQuestionDocument>(COLLECTION_NAME),
      );
    } catch (error) {
      this.logger.error(
        `Failed to ensure writing_questions indexes: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private get collection() {
    return this.db.collection<AdminWritingQuestionDocument>(COLLECTION_NAME);
  }

  async list(
    query: AdminWritingQuestionsListQuery,
  ): Promise<AdminWritingQuestionsListResponse> {
    const filter: Record<string, unknown> = {
      status: query.status ?? { $ne: 'archived' },
    };
    if (query.task) filter.task = query.task;
    if (query.type) filter.type = query.type;
    if (query.search) {
      filter.title = { $regex: escapeRegExp(query.search), $options: 'i' };
    }

    const skip = (query.page - 1) * query.limit;
    const [docs, total] = await Promise.all([
      this.collection
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .toArray(),
      this.collection.countDocuments(filter),
    ]);

    return { items: docs.map(toResponse), total };
  }

  async create(
    body: AdminWritingQuestionCreate,
  ): Promise<AdminWritingQuestionResponse> {
    const now = new Date();
    const contentHash = createWritingQuestionContentHash(toHashRecord(body));

    const doc: AdminWritingQuestionDocument = {
      _id: new ObjectId(),
      task: body.task,
      type: body.type,
      title: body.title,
      prompt: body.prompt,
      ...(body.imageUrl !== undefined && { imageUrl: body.imageUrl }),
      ...(body.sourceUrl !== undefined && { sourceUrl: body.sourceUrl }),
      tags: body.tags ?? [],
      status: 'draft',
      ...(body.difficulty !== undefined && { difficulty: body.difficulty }),
      ...(body.sampleAnswer !== undefined && { sampleAnswer: body.sampleAnswer }),
      sourceName: ADMIN_SOURCE_NAME,
      contentHash,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await this.collection.insertOne(doc);
    } catch (error) {
      throw toConflictOrRethrow(error);
    }

    return toResponse(doc);
  }

  async update(
    id: string,
    body: AdminWritingQuestionUpdate,
  ): Promise<AdminWritingQuestionResponse> {
    const objectId = this.requireObjectId(id);
    const existing = await this.collection.findOne({ _id: objectId });
    if (!existing) throw new NotFoundException(NOT_FOUND_MESSAGE);

    // A `null` value explicitly clears an optional field (`$unset`); an omitted
    // key leaves the current value untouched.
    const setPatch: Partial<AdminWritingQuestionDocument> = {};
    const unsetFields: Record<string, ''> = {};
    for (const [key, value] of Object.entries(body)) {
      if (value === null) unsetFields[key] = '';
      else if (value !== undefined) {
        (setPatch as Record<string, unknown>)[key] = value;
      }
    }

    const merged: AdminWritingQuestionDocument = { ...existing, ...setPatch };
    for (const key of Object.keys(unsetFields)) {
      delete (merged as unknown as Record<string, unknown>)[key];
    }
    const hashChanged = HASH_INPUT_FIELDS.some(
      (field) => existing[field] !== merged[field],
    );

    const setFields: Partial<AdminWritingQuestionDocument> = {
      ...setPatch,
      updatedAt: new Date(),
    };
    if (hashChanged) {
      setFields.contentHash = createWritingQuestionContentHash(toHashRecord(merged));
    }

    const updateDoc: Record<string, unknown> = { $set: setFields };
    if (Object.keys(unsetFields).length > 0) updateDoc.$unset = unsetFields;

    let updated: AdminWritingQuestionDocument | null;
    try {
      updated = await this.collection.findOneAndUpdate(
        { _id: objectId },
        updateDoc,
        { returnDocument: 'after' },
      );
    } catch (error) {
      throw toConflictOrRethrow(error);
    }

    if (!updated) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toResponse(updated);
  }

  async setStatus(
    id: string,
    status: WritingQuestionStatus,
  ): Promise<AdminWritingQuestionResponse> {
    return this.updateStatusOnly(id, status);
  }

  async archive(id: string): Promise<AdminWritingQuestionResponse> {
    return this.updateStatusOnly(id, 'archived');
  }

  async bulkSetStatus(
    ids: string[],
    status: WritingQuestionStatus,
  ): Promise<AdminWritingQuestionsBulkStatusResult> {
    const objectIds = ids
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    if (objectIds.length === 0) return { matchedCount: 0 };

    const result = await this.collection.updateMany(
      { _id: { $in: objectIds } },
      { $set: { status, updatedAt: new Date() } },
    );
    return { matchedCount: result.matchedCount };
  }

  private async updateStatusOnly(
    id: string,
    status: WritingQuestionStatus,
  ): Promise<AdminWritingQuestionResponse> {
    const objectId = this.requireObjectId(id);
    const updated = await this.collection.findOneAndUpdate(
      { _id: objectId },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!updated) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toResponse(updated);
  }

  private requireObjectId(id: string): ObjectId {
    if (!ObjectId.isValid(id)) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return new ObjectId(id);
  }
}

/** Build a hash-input record from admin content fields; tags/status/rawPayload are unused by the hash but required to satisfy the shared type. */
function toHashRecord(input: {
  task: 'task1' | 'task2';
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  sourceUrl?: string;
}): NormalizedWritingQuestionRecord {
  return {
    task: input.task,
    type: input.type,
    title: input.title,
    prompt: input.prompt,
    imageUrl: input.imageUrl,
    sourceUrl: input.sourceUrl,
    tags: [],
    status: 'draft',
    sourceName: ADMIN_SOURCE_NAME,
    rawPayload: {},
  };
}

function toResponse(doc: AdminWritingQuestionDocument): AdminWritingQuestionResponse {
  return {
    id: String(doc._id),
    task: doc.task,
    type: doc.type,
    title: doc.title,
    prompt: doc.prompt,
    ...(doc.imageUrl && { imageUrl: doc.imageUrl }),
    ...(doc.sourceUrl && { sourceUrl: doc.sourceUrl }),
    tags: doc.tags ?? [],
    status: doc.status,
    ...(doc.difficulty && { difficulty: doc.difficulty }),
    ...(doc.sampleAnswer && { sampleAnswer: doc.sampleAnswer }),
    ...(doc.sourceName && { sourceName: doc.sourceName }),
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toConflictOrRethrow(error: unknown): Error {
  if (isDuplicateKeyError(error)) {
    return new ConflictException(
      'A writing question with the same content already exists (it may currently be archived — restore that one instead of creating a duplicate)',
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}

function isDuplicateKeyError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const err = error as { code?: number; message?: string };
  return err.code === 11000 || (typeof err.message === 'string' && err.message.includes('E11000'));
}
