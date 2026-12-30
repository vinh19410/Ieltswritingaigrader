import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type { AdminWritingQuestionResponse } from '@writebuddy/contracts';
import { createD1Client, toUtcIso24, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../env';
import { isReusableWritingQuestionsKey } from '../services/admin-r2-upload';
import {
  loadSurfacesByQuestionIds,
  mapAdminQuestionRow,
  parseQuestionMeta,
  parseYoupassAssetId,
  serializeQuestionMeta,
} from '../services/admin-writing-questions-helpers';
import {
  runRemoveWatermarkEditStep,
  type EditedWatermarkImageResult,
  type LoadedWatermarkQuestion,
} from '../services/remove-watermark-core';
import { validateWatermarkSourceUrl } from '../services/remove-watermark-io';
import { findQuestionRowById } from '../services/writing-questions-service';
import type { WorkerDeps } from '../types';
import type { WorkflowStepLike } from './grading-types';

const R2_KEY_PREFIX = 'writing-questions';
const NOT_FOUND_MESSAGE = 'Writing question not found';

export interface RemoveWatermarkWorkflowParams {
  questionId: string;
  requestedBy?: string;
}

export interface RemoveWatermarkWorkflowOutcome {
  status: 'completed';
  questionId: string;
  imageUrl: string;
  r2Key: string;
}

export async function runLoadWatermarkQuestionStep(
  questionId: string,
  env: WorkerEnv,
): Promise<LoadedWatermarkQuestion> {
  const db = createD1Client(env.DB, 'first-primary');
  const row = await findQuestionRowById(db, questionId);
  if (!row) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });

  const meta = parseQuestionMeta(row.metaJson);
  const currentImageUrl = row.sourceImageUrl?.trim() ?? '';
  const sourceUrl = meta.sourceImageUrl?.trim() || currentImageUrl;
  if (!sourceUrl) {
    throw new HTTPException(400, { message: 'Câu hỏi không có ảnh để xử lý' });
  }
  const validatedSourceUrl = validateWatermarkSourceUrl(sourceUrl, env);

  const r2PublicUrlPrefix = (env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  const reusesExistingR2Key =
    r2PublicUrlPrefix.length > 0 && currentImageUrl.startsWith(`${r2PublicUrlPrefix}/`);

  let previousR2Key: string | undefined;
  if (reusesExistingR2Key) {
    const candidate = currentImageUrl.slice(r2PublicUrlPrefix.length + 1);
    if (isReusableWritingQuestionsKey(candidate)) {
      previousR2Key = candidate;
    }
  }

  const versionSuffix = crypto.randomUUID().slice(0, 8);
  const assetId = parseYoupassAssetId(validatedSourceUrl);
  const r2Key = assetId
    ? `${R2_KEY_PREFIX}/${assetId}-${versionSuffix}.webp`
    : `${R2_KEY_PREFIX}/manual/${questionId}-${versionSuffix}.webp`;

  const shouldSelfHealSource = !meta.sourceImageUrl && !reusesExistingR2Key;
  return {
    questionId,
    sourceUrl: validatedSourceUrl,
    r2Key,
    ...(previousR2Key ? { previousR2Key } : {}),
    shouldSelfHealSource,
    originalImageUrl: currentImageUrl,
  };
}

export async function runPersistWatermarkImageStep(
  loaded: LoadedWatermarkQuestion,
  edited: EditedWatermarkImageResult,
  env: WorkerEnv,
  deps?: WorkerDeps,
): Promise<RemoveWatermarkWorkflowOutcome> {
  const db = createD1Client(env.DB, 'first-primary');
  const current = await findQuestionRowById(db, loaded.questionId);
  if (!current) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });

  const meta = parseQuestionMeta(current.metaJson);
  meta.imageUrl = edited.imageUrl;
  if (loaded.shouldSelfHealSource && !meta.sourceImageUrl && loaded.originalImageUrl) {
    meta.sourceImageUrl = loaded.originalImageUrl;
  }

  const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());
  await db
    .update(writingQuestions)
    .set({
      sourceImageUrl: edited.imageUrl,
      visualInventoryJson: null,
      metaJson: serializeQuestionMeta(meta),
      updatedAt: nowIso,
    })
    .where(eq(writingQuestions.id, loaded.questionId));

  if (
    loaded.previousR2Key &&
    loaded.previousR2Key !== loaded.r2Key &&
    loaded.originalImageUrl &&
    env.R2_BUCKET
  ) {
    try {
      const stillReferenced = await db
        .select({ id: writingQuestions.id })
        .from(writingQuestions)
        .where(eq(writingQuestions.sourceImageUrl, loaded.originalImageUrl))
        .limit(1);
      if (stillReferenced.length === 0) {
        await env.R2_BUCKET.delete(loaded.previousR2Key);
      }
    } catch (err) {
      console.warn(
        `[remove-watermark] Could not delete superseded R2 key ${loaded.previousR2Key}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return {
    status: 'completed',
    questionId: loaded.questionId,
    imageUrl: edited.imageUrl,
    r2Key: loaded.r2Key,
  };
}

/**
 * Testable core of `RemoveWatermarkWorkflow`:
 * - Step 1 (`load-question`): D1 `first-primary` lookup + safe `writing-questions/` R2 key
 * - Step 2 (`edit-image`): `retries: { limit: 0 }`, `openAiOnlyEnv` omits `DB` (0 D1 calls),
 *   bounded <=8MB streaming download + GPT Image 2 + chunked 64 KB `b64_json` decode + `R2_BUCKET.put()`
 * - Step 3 (`persist-image-url`): D1 `first-primary` update + self-heal `sourceImageUrl`
 */
export async function executeRemoveWatermarkWorkflow(
  params: RemoveWatermarkWorkflowParams,
  env: WorkerEnv,
  step: WorkflowStepLike,
  deps?: WorkerDeps,
): Promise<RemoveWatermarkWorkflowOutcome> {
  const loaded = await step.do('load-question', () =>
    runLoadWatermarkQuestionStep(params.questionId, env),
  );

  const { DB: _forbiddenDb, ...openAiOnlyEnv } = env;
  const edited = await step.do(
    'edit-image',
    { retries: { limit: 0, delay: '1 second' } },
    () => runRemoveWatermarkEditStep(loaded, openAiOnlyEnv, deps),
  );

  return step.do('persist-image-url', () =>
    runPersistWatermarkImageStep(loaded, edited, env, deps),
  );
}

const syncPassthroughStep: WorkflowStepLike = {
  async do<T>(_name: string, configOrFn: unknown, maybeFn?: () => Promise<T>): Promise<T> {
    const fn = typeof configOrFn === 'function' ? (configOrFn as () => Promise<T>) : maybeFn!;
    return fn();
  },
};

export async function runRemoveWatermarkSync(
  questionId: string,
  env: WorkerEnv,
  deps?: WorkerDeps,
): Promise<AdminWritingQuestionResponse> {
  await executeRemoveWatermarkWorkflow({ questionId }, env, syncPassthroughStep, deps);
  const db = createD1Client(env.DB, 'first-primary');
  const updated = await findQuestionRowById(db, questionId);
  if (!updated) throw new HTTPException(404, { message: NOT_FOUND_MESSAGE });
  const surfaceMap = await loadSurfacesByQuestionIds(db, [questionId]);
  return mapAdminQuestionRow(updated, surfaceMap.get(questionId) ?? []);
}

export class RemoveWatermarkWorkflow extends WorkflowEntrypoint<
  WorkerEnv,
  RemoveWatermarkWorkflowParams
> {
  async run(
    event: Readonly<WorkflowEvent<RemoveWatermarkWorkflowParams>>,
    step: WorkflowStep,
  ): Promise<RemoveWatermarkWorkflowOutcome> {
    return executeRemoveWatermarkWorkflow(
      event.payload,
      this.env,
      step as unknown as WorkflowStepLike,
    );
  }
}
