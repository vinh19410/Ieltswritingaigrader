import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { EssaySubmission } from '@writebuddy/contracts';
import { normalizeWritingQuestionType } from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import { resolveVisualHashStream, type VisualHashIdentity } from '../extraction/visual-hash-stream';
import type { WorkerDeps } from '../types';
import { isLocalDevEnabled } from '../utils/local-dev';

function normalizePromptText(value: string): string {
  return value.trim().replaceAll(/\s+/g, ' ');
}

export function computeQuestionSourceHash(
  question: { type: string; promptText: string },
  imageUrl: string,
  imageContentHash: string,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        task: 'task1',
        type: normalizeWritingQuestionType(question.type),
        prompt: normalizePromptText(question.promptText),
        imageUrl: normalizePromptText(imageUrl),
        imageContentHash,
      }),
    )
    .digest('hex');
}

/** Hashes a question image; undefined when its host is not allowed or it cannot be read. */
export async function resolveTask1Image(
  imageUrl: string,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'resolveVisualHash'>,
): Promise<VisualHashIdentity | undefined> {
  if (deps?.resolveVisualHash) return deps.resolveVisualHash(imageUrl, env);
  return resolveVisualHashStream(
    imageUrl,
    {
      configuredHosts: env.SAMPLE_ESSAY_IMAGE_HOSTS,
      defaultHosts: ['cms.youpass.vn'],
      r2PublicUrl: env.R2_PUBLIC_URL,
    },
    deps?.fetchFn,
    { enabled: isLocalDevEnabled(env), bucket: env.R2_BUCKET },
  );
}

export async function resolveTask1VisualIdentity(
  db: WriteBuddyD1Db,
  essay: EssaySubmission,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'resolveVisualHash'>,
): Promise<{ hash: string; url: string } | undefined> {
  if (essay.task !== 'task1' || !essay.questionId) return undefined;

  const rows = await db
    .select({
      task: writingQuestions.task,
      type: writingQuestions.type,
      promptText: writingQuestions.promptText,
      sourceImageUrl: writingQuestions.sourceImageUrl,
    })
    .from(writingQuestions)
    .where(and(eq(writingQuestions.id, essay.questionId), eq(writingQuestions.status, 'published')))
    .limit(1);

  const q = rows[0];
  if (!q || !q.sourceImageUrl || q.task !== 'task1') return undefined;
  if (
    normalizeWritingQuestionType(q.type) !== normalizeWritingQuestionType(essay.type)
    || normalizePromptText(q.promptText) !== normalizePromptText(essay.question)
  ) {
    return undefined;
  }

  const visual = await resolveTask1Image(q.sourceImageUrl, env, deps);
  if (!visual) return undefined;
  return { hash: computeQuestionSourceHash(q, visual.url, visual.contentHash), url: visual.url };
}
