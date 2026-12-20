import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { EssaySubmission } from '@writebuddy/contracts';
import { normalizeWritingQuestionType } from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import { resolveVisualHashStream } from '../extraction/visual-hash-stream';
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

  const visual = deps?.resolveVisualHash
    ? await deps.resolveVisualHash(q.sourceImageUrl, env)
    : await resolveVisualHashStream(
        q.sourceImageUrl,
        {
          configuredHosts: env.SAMPLE_ESSAY_IMAGE_HOSTS,
          defaultHosts: ['cms.youpass.vn'],
          r2PublicUrl: env.R2_PUBLIC_URL,
        },
        deps?.fetchFn,
        { enabled: isLocalDevEnabled(env), bucket: env.R2_BUCKET },
      );

  if (!visual) return undefined;
  return { hash: computeQuestionSourceHash(q, visual.url, visual.contentHash), url: visual.url };
}
