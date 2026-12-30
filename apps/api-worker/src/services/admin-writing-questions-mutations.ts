import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  AdminSurfaceCascade,
  AdminWritingQuestionCreate,
  AdminWritingQuestionResponse,
  AdminWritingQuestionUpdate,
} from '@writebuddy/contracts';
import {
  isD1UniqueConstraintError,
  toUtcIso24,
  writingQuestions,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { computeAdminSampleEssayCascade } from './admin-learning-content-helpers';
import { isReusableWritingQuestionsKey } from './admin-r2-upload';
import {
  computeWritingQuestionContentHash,
  generateObjectIdHex,
  loadSurfacesByQuestionIds,
  mapAdminQuestionRow,
  parseQuestionMeta,
  serializeQuestionMeta,
} from './admin-writing-questions-helpers';
import { findQuestionRowById } from './writing-questions-service';

type QuestionImageStorageEnv = Pick<WorkerEnv, 'R2_BUCKET' | 'R2_PUBLIC_URL'>;

async function deleteSupersededQuestionImageQuietly(
  db: WriteBuddyD1Db,
  storage: QuestionImageStorageEnv | undefined,
  previousImageUrl: string | null | undefined,
): Promise<void> {
  if (!storage?.R2_BUCKET || !previousImageUrl) return;
  const r2PublicUrlPrefix = (storage.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  if (!r2PublicUrlPrefix || !previousImageUrl.startsWith(`${r2PublicUrlPrefix}/`)) return;

  const candidateKey = previousImageUrl.slice(r2PublicUrlPrefix.length + 1);
  if (!isReusableWritingQuestionsKey(candidateKey)) return;

  try {
    const stillReferenced = await db
      .select({ id: writingQuestions.id })
      .from(writingQuestions)
      .where(eq(writingQuestions.sourceImageUrl, previousImageUrl))
      .limit(1);
    if (stillReferenced.length > 0) return;
    await storage.R2_BUCKET.delete(candidateKey);
  } catch (err) {
    console.warn(
      `[admin-questions] Could not delete superseded R2 key ${candidateKey}:`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

const ADMIN_SOURCE_NAME = 'admin';
const NOT_FOUND_MESSAGE = 'Writing question not found';
const DUPLICATE_CONTENT_MESSAGE =
  'A writing question with the same content already exists (it may currently be archived — restore that one instead of creating a duplicate)';

export async function createAdminQuestion(
  db: WriteBuddyD1Db,
  body: AdminWritingQuestionCreate,
  now: Date = new Date(),
): Promise<AdminWritingQuestionResponse> {
  const nowIso = toUtcIso24(now);
  const id = generateObjectIdHex();
  const effectiveImageUrl = body.task === 'task2' ? undefined : body.imageUrl;
  const contentHash = computeWritingQuestionContentHash({
    task: body.task,
    type: body.type,
    title: body.title,
    prompt: body.prompt,
    imageUrl: effectiveImageUrl,
    sourceUrl: body.sourceUrl,
  });

  const metaJson = serializeQuestionMeta({
    ...(body.difficulty !== undefined ? { difficulty: body.difficulty } : {}),
    ...(body.sampleAnswer !== undefined ? { sampleAnswer: body.sampleAnswer } : {}),
    ...(effectiveImageUrl !== undefined ? { imageUrl: effectiveImageUrl } : {}),
    sourceName: ADMIN_SOURCE_NAME,
  });

  try {
    const inserted = await db
      .insert(writingQuestions)
      .values({
        id,
        contentHash,
        task: body.task,
        type: body.type,
        status: 'draft',
        title: body.title,
        promptText: body.prompt,
        sourceUrl: body.sourceUrl ?? null,
        sourceImageUrl: effectiveImageUrl ?? null,
        tagsJson: JSON.stringify(body.tags ?? []),
        visualInventoryJson: null,
        metaJson,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    return mapAdminQuestionRow(inserted[0]!, []);
  } catch (err) {
    if (isD1UniqueConstraintError(err, 'content_hash')) {
      throw new HTTPException(409, { message: DUPLICATE_CONTENT_MESSAGE });
    }
    throw err;
  }
}

export async function updateAdminQuestion(
  db: WriteBuddyD1Db,
  id: string,
  body: AdminWritingQuestionUpdate,
  now: Date = new Date(),
  storage?: QuestionImageStorageEnv,
): Promise<AdminWritingQuestionResponse & { cascade?: AdminSurfaceCascade }> {
  const existing = await findQuestionRowById(db, id);
  if (!existing) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });

  const meta = parseQuestionMeta(existing.metaJson);
  const nextTask = (body.task ?? existing.task) as 'task1' | 'task2';
  const nextType = body.type ?? existing.type;
  const nextTitle = body.title ?? existing.title;
  const nextPrompt = body.prompt ?? existing.promptText;
  const nextImageUrl =
    nextTask === 'task2'
      ? null
      : body.imageUrl === undefined
        ? existing.sourceImageUrl
        : body.imageUrl;
  const nextSourceUrl = body.sourceUrl === undefined ? existing.sourceUrl : body.sourceUrl;
  const nextTagsJson = body.tags === undefined ? existing.tagsJson : JSON.stringify(body.tags);

  if (nextTask === 'task2') {
    delete meta.imageUrl;
    delete meta.sourceImageUrl;
  } else {
    if (body.sourceImageUrl === null) delete meta.sourceImageUrl;
    if (body.imageUrl === null) delete meta.imageUrl;
    else if (typeof body.imageUrl === 'string') meta.imageUrl = body.imageUrl;
  }
  if (body.difficulty === null) delete meta.difficulty;
  else if (typeof body.difficulty === 'string') meta.difficulty = body.difficulty;
  if (body.sampleAnswer === null) delete meta.sampleAnswer;
  else if (typeof body.sampleAnswer === 'string') meta.sampleAnswer = body.sampleAnswer;

  const imageChanged = (nextImageUrl ?? null) !== (existing.sourceImageUrl ?? null);
  const hashChanged =
    nextTask !== existing.task ||
    nextType !== existing.type ||
    nextTitle !== existing.title ||
    nextPrompt !== existing.promptText ||
    imageChanged ||
    (nextSourceUrl ?? null) !== (existing.sourceUrl ?? null);

  const nextContentHash = hashChanged
    ? computeWritingQuestionContentHash({
        task: nextTask,
        type: nextType,
        title: nextTitle,
        prompt: nextPrompt,
        imageUrl: nextImageUrl ?? undefined,
        sourceImageUrl: meta.sourceImageUrl,
        sourceUrl: nextSourceUrl ?? undefined,
      })
    : existing.contentHash;

  const essaySourceChanged =
    nextTask !== existing.task ||
    nextType !== existing.type ||
    nextPrompt !== existing.promptText ||
    imageChanged;

  let updatedRow;
  try {
    const rows = await db
      .update(writingQuestions)
      .set({
        task: nextTask,
        type: nextType,
        title: nextTitle,
        promptText: nextPrompt,
        sourceImageUrl: nextImageUrl ?? null,
        sourceUrl: nextSourceUrl ?? null,
        tagsJson: nextTagsJson,
        contentHash: nextContentHash,
        ...(imageChanged ? { visualInventoryJson: null } : {}),
        metaJson: serializeQuestionMeta(meta),
        updatedAt: toUtcIso24(now),
      })
      .where(eq(writingQuestions.id, id))
      .returning();
    updatedRow = rows[0];
  } catch (err) {
    if (isD1UniqueConstraintError(err, 'content_hash')) {
      throw new HTTPException(409, { message: DUPLICATE_CONTENT_MESSAGE });
    }
    throw err;
  }

  if (!updatedRow) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });
  if (imageChanged && existing.sourceImageUrl) {
    await deleteSupersededQuestionImageQuietly(db, storage, existing.sourceImageUrl);
  }
  const surfaceMap = await loadSurfacesByQuestionIds(db, [id]);
  const surfaces = surfaceMap.get(id) ?? [];
  const base = mapAdminQuestionRow(updatedRow, surfaces);
  if (!essaySourceChanged) return base;

  return {
    ...base,
    cascade: computeAdminSampleEssayCascade(updatedRow, surfaces),
  };
}
