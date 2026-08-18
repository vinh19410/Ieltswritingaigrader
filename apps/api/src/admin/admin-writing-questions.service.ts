import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  type OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db, ObjectId } from 'mongodb';
import type {
  AdminWritingQuestionCreate,
  AdminWritingQuestionResponse,
  AdminWritingQuestionUpdate,
  AdminWritingQuestionsListQuery,
  AdminWritingQuestionsListResponse,
  AdminSurfaceCascade,
  WritingQuestionStatus,
} from '@writebuddy/contracts';
import { GUIDE_SCHEMA_VERSION } from '@writebuddy/contracts';
import { MONGO_DB } from '../database/database.constants';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { COLLOCATION_PROMPT_VERSION, toCurrentCollocationGroups } from '../writing-questions/collocation.service';
import { resolveCurrentSampleEssayEntry } from '../writing-questions/sample-essay-framework.service';
import { isCachedWritingGuideCurrent } from '../writing-questions/writing-guide-model-output';
import { hasMatchingTask1VisualStamp, type Task1VisualInventory } from '../writing-questions/task1-visual-inventory';
import type { WritingQuestionSampleDoc } from '../writing-questions/sample-essay-types';
import {
  computeSampleEssayStaleCascade,
  type AdminLearningContentQuestion,
} from './admin-question-learning-content.service';
import type { WritingQuestionDocument } from '../writing-question-importer/build-writing-question-document';
import { createWritingQuestionContentHash } from '../writing-question-importer/create-writing-question-content-hash';
import { ensureWritingQuestionIndexes } from '../writing-question-importer/ensure-writing-question-indexes';
import type { NormalizedWritingQuestionRecord } from '../writing-question-importer/writing-question-import-schema';
import {
  IMAGE_PIPELINE_FACTORY,
  type ImagePipelineFactory,
} from '../writing-question-crawler/crawl-writing-questions.service';
import {
  createImagePipeline,
  resolveImagePipelineConfig,
} from '../writing-question-crawler/image-watermark-pipeline';
import { parseYoupassAssetId } from '../writing-question-crawler/parse-youpass-asset-id';
import {
  GPT_IMAGE_2_MODEL,
  createDefaultRemoveWatermarkViaGptImage2,
  type RemoveWatermarkFn,
} from './remove-watermark-via-gpt-image-2';

const COLLECTION_NAME = 'writing_questions';
const ADMIN_SOURCE_NAME = 'admin';
const NOT_FOUND_MESSAGE = 'Writing question not found';
const R2_KEY_PREFIX = 'writing-questions';

/** Fields that feed the dedupe content hash; changing any forces a hash recompute. */
const HASH_INPUT_FIELDS = [
  'task',
  'type',
  'title',
  'prompt',
  'imageUrl',
  'sourceUrl',
] as const;

/**
 * Fields the sample essay anchors its source hash to. Editing any of these can
 * flip the essay hash (and therefore its freshness) even though the caches
 * themselves are never touched by a metadata update.
 */
const ESSAY_SOURCE_FIELDS = ['task', 'type', 'prompt', 'imageUrl'] as const;

interface AdminWritingQuestionDocument {
  _id: ObjectId;
  task: 'task1' | 'task2';
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  // Original pre-R2 image URL (YouPass CMS or any other source), preserved so
  // a later manual re-dewatermark can re-download from the untouched source
  // instead of re-processing an already-cleaned R2 copy. Populated by the
  // crawler pipeline (build-writing-question-document.ts) and, for docs that
  // never had one, self-healed by `removeWatermark()` below.
  sourceImageUrl?: string;
  sourceUrl?: string;
  tags: string[];
  status: WritingQuestionStatus;
  difficulty?: string;
  sampleAnswer?: string;
  sourceName?: string;
  contentHash: string;
  createdAt: Date;
  updatedAt: Date;
  // Cached learning surfaces live on these same runtime documents (written by
  // the generate/prewarm paths and the admin learning-content service);
  // declared loosely here so the post-update essay-cascade check can read
  // them off the doc this service loads.
  writingGuide?: unknown;
  collocationSuggestions?: unknown;
  visualInventory?: unknown;
  sampleEssay?: { sections: unknown[]; generatedAt: Date };
  sampleEssayFrameworks?: Record<
    string,
    { sourceHash: string; sections: unknown[]; generatedAt: Date }
  >;
}

export interface AdminWritingQuestionsBulkStatusResult {
  matchedCount: number;
}

@Injectable()
export class AdminWritingQuestionsService implements OnModuleInit {
  private readonly logger = new Logger(AdminWritingQuestionsService.name);
  private readonly removeWatermarkFn: RemoveWatermarkFn;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    // Optional + defaulted (not just `@Optional()`) so direct `new
    // AdminWritingQuestionsService(db)` construction — every existing unit
    // test does this, bypassing Nest DI entirely — still gets a working (if
    // R2-unconfigured) factory. Real app wiring supplies this via
    // AdminModule's own IMAGE_PIPELINE_FACTORY provider (duplicated from,
    // not shared with, WritingQuestionCrawlerModule — see admin.module.ts).
    @Inject(IMAGE_PIPELINE_FACTORY)
    private readonly imagePipelineFactory: ImagePipelineFactory = () =>
      createImagePipeline(resolveImagePipelineConfig((key) => process.env[key])),
    /**
     * Admin-only dewatermark engine (GPT Image 2). `@Optional` so Nest does
     * not require a provider; unit tests pass a mock positionally. Production
     * uses the lazy default (reads OPENAI_API_KEY on first call, not at boot).
     */
    @Optional() removeWatermarkFn?: RemoveWatermarkFn,
  ) {
    this.removeWatermarkFn = removeWatermarkFn ?? createDefaultRemoveWatermarkViaGptImage2();
  }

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

    // Aggregate errors propagate on purpose: a failing essays read must fail
    // the list loudly instead of rendering an untrusted zero column.
    const ids = docs.map((doc) => String(doc._id));
    const submissionCounts =
      ids.length > 0
        ? await this.countSubmissionsByQuestionIds(ids)
        : new Map<string, number>();

    return {
      items: docs.map((doc) => ({
        ...toResponse(doc),
        submissionCount: submissionCounts.get(String(doc._id)) ?? 0,
      })),
      total,
    };
  }

  /**
   * Page-scoped submission counts: one attempt = one `essays` document whose
   * `questionId` (canonical lowercase hex) equals the question id string. A
   * single aggregate covers the whole page (max 50 ids) to avoid N+1; essays
   * without a `questionId` never match.
   */
  private async countSubmissionsByQuestionIds(
    ids: string[],
  ): Promise<Map<string, number>> {
    const rows = await this.db
      .collection('essays')
      .aggregate<{ _id: string; count: number }>([
        { $match: { questionId: { $in: ids } } },
        { $group: { _id: '$questionId', count: { $sum: 1 } } },
      ])
      .toArray();
    return new Map(rows.map((row) => [row._id, row.count]));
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
  ): Promise<AdminWritingQuestionResponse & { cascade?: AdminSurfaceCascade }> {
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
    const essaySourceChanged = ESSAY_SOURCE_FIELDS.some(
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
    // Metadata edits never touch the caches themselves (no $unset, no
    // rewrite), but a change to an essay-source field can leave the cached
    // essay anchored to stale sources — attach the cascade so the admin UI
    // can warn before the next public read lazy-regenerates it.
    if (!essaySourceChanged) return toResponse(updated);
    return {
      ...toResponse(updated),
      // Runtime docs carry the caches (declared loosely above); the cascade
      // helper reads them off the post-update doc.
      cascade: computeSampleEssayStaleCascade(
        updated as unknown as AdminLearningContentQuestion,
      ),
    };
  }

  /**
   * Metadata-only detail for the admin console. Any status (draft, published,
   * archived) — visibility filtering is a public-endpoint concern. The cached
   * learning surfaces, contentHash, and rawPayload are intentionally absent;
   * the learning-content service owns those reads.
   */
  async getById(id: string): Promise<AdminWritingQuestionResponse> {
    const objectId = this.requireObjectId(id);
    const doc = await this.collection.findOne({ _id: objectId });
    if (!doc) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toResponse(doc);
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

  /**
   * Manual re-dewatermark: download the question's image (preferring the
   * untouched `sourceImageUrl` over an already-cleaned `imageUrl`), run
   * GPT Image 2 (`gpt-image-2` images.edit) to remove residual watermarks,
   * force-upload to R2, and persist the result. Crawler/batch still use
   * ImageMagick; this admin path does not fall back to magick.
   * Deliberately does NOT recompute `contentHash` and does NOT change the
   * *value* of `imageUrl`/`sourceImageUrl` when reusing an existing R2 key —
   * both keep the hash anchor stable (create-writing-question-content-hash.ts
   * hashes `sourceImageUrl ?? imageUrl`). Atomic: the DB is only written after
   * download+dewatermark+upload all succeed; any failure leaves the doc
   * untouched and surfaces as a 500 for the admin to retry.
   */
  async removeWatermark(id: string): Promise<AdminWritingQuestionResponse> {
    const objectId = this.requireObjectId(id);
    const doc = await this.collection.findOne({ _id: objectId });
    if (!doc) throw new NotFoundException(NOT_FOUND_MESSAGE);

    const sourceUrl = doc.sourceImageUrl?.trim() || doc.imageUrl?.trim();
    if (!sourceUrl) {
      throw new BadRequestException('Câu hỏi không có ảnh để xử lý');
    }
    // SSRF-lite: admin-only endpoint, but still reject anything that isn't a
    // plain http(s) URL before handing it to `fetch`.
    if (!sourceUrl.startsWith('http://') && !sourceUrl.startsWith('https://')) {
      throw new BadRequestException('URL ảnh không hợp lệ');
    }

    // Trailing slash on R2_PUBLIC_URL is a valid env config either way —
    // normalize before comparing/stripping so the prefix match is exact.
    const r2PublicUrlPrefix = (process.env.R2_PUBLIC_URL ?? '').replace(/\/+$/, '');
    const currentImageUrl = doc.imageUrl?.trim() ?? '';
    const reusesExistingR2Key =
      r2PublicUrlPrefix.length > 0 && currentImageUrl.startsWith(`${r2PublicUrlPrefix}/`);

    let r2Key: string;
    if (reusesExistingR2Key) {
      // Overwrite the exact same object the doc already points at — no URL
      // change, no orphan object.
      r2Key = currentImageUrl.slice(r2PublicUrlPrefix.length + 1);
    } else {
      const assetId = parseYoupassAssetId(sourceUrl);
      r2Key = assetId
        ? `${R2_KEY_PREFIX}/${assetId}.png`
        : `${R2_KEY_PREFIX}/manual/${id}.png`;
    }

    // Only backfill `sourceImageUrl` when the doc never had one AND the
    // current `imageUrl` isn't already an R2 URL — never anchor it to an R2
    // URL (that would poison the hash-input on a future PATCH).
    const shouldSelfHealSource = !doc.sourceImageUrl && !reusesExistingR2Key;

    // Pipeline is still used for download + R2 upload only; dewatermark is GPT.
    const pipeline = this.imagePipelineFactory();
    const t0 = Date.now();
    let newImageUrl: string;
    try {
      const original = await pipeline.downloadImage(sourceUrl, 1);
      const cleaned = await this.removeWatermarkFn(original);
      newImageUrl = await pipeline.uploadR2(r2Key, cleaned);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[admin-remove-watermark] fail id=${id} key=${r2Key} model=${GPT_IMAGE_2_MODEL}: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException(`Xử lý ảnh thất bại: ${message}`);
    }

    const setFields: Partial<AdminWritingQuestionDocument> = {
      imageUrl: newImageUrl,
      updatedAt: new Date(),
    };
    if (shouldSelfHealSource) {
      setFields.sourceImageUrl = currentImageUrl;
    }

    await this.collection.updateOne({ _id: objectId }, { $set: setFields });
    this.logger.log(
      `[admin-remove-watermark] ok id=${id} key=${r2Key} model=${GPT_IMAGE_2_MODEL} ms=${Date.now() - t0}`,
    );

    const updated = await this.collection.findOne({ _id: objectId });
    if (!updated) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return toResponse(updated);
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

  /**
   * Upload a raw admin-provided image buffer to R2 and return the public URL.
   * Does not touch Mongo — the client sets form.imageUrl and persists via
   * create/update. R2 key selection:
   * 1. Reuse key when existingImageUrl is a sanitized writing-questions/* R2 URL
   * 2. Else valid questionId → writing-questions/manual/{id}.{ext}
   * 3. Else create-mode tmp key writing-questions/manual/tmp-{uuid}.{ext}
   */
  async uploadImage(params: {
    file: { buffer: Buffer; mimetype: string; size: number };
    existingImageUrl?: string;
    questionId?: string;
  }): Promise<{ imageUrl: string }> {
    const ext = mimeToExt(params.file.mimetype);
    if (!ext) {
      throw new BadRequestException('Định dạng file không hỗ trợ');
    }

    const key = this.resolveUploadKey({
      existingImageUrl: params.existingImageUrl,
      questionId: params.questionId,
      ext,
    });

    const pipeline = this.imagePipelineFactory();
    const t0 = Date.now();
    try {
      const imageUrl = await pipeline.uploadR2(key, params.file.buffer, params.file.mimetype);
      this.logger.log(
        `[admin-upload-image] ok key=${key} sizeBytes=${params.file.size} ms=${Date.now() - t0}`,
      );
      return { imageUrl };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[admin-upload-image] fail key=${key}: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException(`Upload ảnh thất bại: ${message}`);
    }
  }

  /**
   * Pick R2 object key for a manual admin upload. Sanitize reuse-key branch:
   * empty / query / fragment / non-writing-questions prefix → fall through.
   * Invalid ObjectId questionId is a hard 400 (do not silent-tmp).
   */
  private resolveUploadKey(input: {
    existingImageUrl?: string;
    questionId?: string;
    ext: string;
  }): string {
    const r2PublicUrlPrefix = (process.env.R2_PUBLIC_URL ?? '').replace(/\/+$/, '');
    const existing = input.existingImageUrl?.trim() ?? '';

    if (r2PublicUrlPrefix.length > 0 && existing.startsWith(`${r2PublicUrlPrefix}/`)) {
      const candidateKey = existing.slice(r2PublicUrlPrefix.length + 1);
      if (isReusableWritingQuestionsKey(candidateKey)) {
        return candidateKey;
      }
    }

    if (input.questionId !== undefined && input.questionId !== '') {
      if (!ObjectId.isValid(input.questionId)) {
        throw new BadRequestException('questionId không hợp lệ');
      }
      return `${R2_KEY_PREFIX}/manual/${input.questionId}.${input.ext}`;
    }

    return `${R2_KEY_PREFIX}/manual/tmp-${randomUUID()}.${input.ext}`;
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
    ...computeSurfaceFlags(doc),
  };
}

function computeSurfaceFlags(doc: AdminWritingQuestionDocument): {
  hasWritingGuide: boolean;
  hasCollocations: boolean;
  hasSampleEssay: boolean;
} {
  const guide = doc.writingGuide as
    | { version?: string; sections?: unknown; visualContentHash?: string }
    | undefined;
  const collocations = doc.collocationSuggestions as
    | { version?: string; groups?: unknown; visualContentHash?: string }
    | undefined;
  const inventoryDoc = {
    task: doc.task,
    imageUrl: doc.imageUrl,
    visualInventory: doc.visualInventory as Task1VisualInventory | undefined,
  };
  return {
    hasWritingGuide: Boolean(
      guide
        && guide.version === GUIDE_SCHEMA_VERSION
        && isCachedWritingGuideCurrent(doc.task, guide.sections)
        && (doc.task !== 'task1' || hasMatchingTask1VisualStamp(inventoryDoc, guide.visualContentHash)),
    ),
    hasCollocations: Boolean(
      collocations
        && collocations.version === COLLOCATION_PROMPT_VERSION
        && toCurrentCollocationGroups(collocations.groups) !== null
        && (doc.task !== 'task1' || hasMatchingTask1VisualStamp(inventoryDoc, collocations.visualContentHash)),
    ),
    hasSampleEssay:
      resolveCurrentSampleEssayEntry(doc as WritingQuestionSampleDoc, IELTS_WRITING_FRAMEWORK_VERSION)
      !== undefined,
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

const ALLOWED_UPLOAD_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function mimeToExt(mimetype: string): string | null {
  return ALLOWED_UPLOAD_MIME_TO_EXT[mimetype] ?? null;
}

/** Reuse-key must be non-empty writing-questions/* without query/fragment. */
function isReusableWritingQuestionsKey(key: string): boolean {
  if (!key) return false;
  if (key.includes('?') || key.includes('#')) return false;
  if (!key.startsWith(`${R2_KEY_PREFIX}/`)) return false;
  return true;
}
