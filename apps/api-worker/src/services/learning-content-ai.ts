import { and, eq } from 'drizzle-orm';
import type OpenAI from 'openai';
import {
  createD1Client,
  writingQuestionSurfaces,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';
import {
  buildLearningContentCompletionParams,
  LEARNING_CONTENT_DEFAULT_MODEL,
  resolveLearningContentRuntime,
  type DomainChatMessageParam,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { ChatCompletionResult, WorkerDeps } from '../types';
import { createWorkerOpenAi } from '../utils/openai-client';

export type SurfaceType = 'writing_guide' | 'collocations' | 'sample_essay';

export interface SurfaceGenerateOptions {
  allowUnpublished?: boolean;
  force?: boolean;
  operatorUserId?: string;
}

export interface SurfaceRow {
  questionId: string;
  surfaceType: string;
  version: string;
  sourceHash: string;
  generatedAt: string;
  payloadJson: string;
}

export async function readSurfaceRow(
  db: WriteBuddyD1Db,
  questionId: string,
  surfaceType: SurfaceType,
  version: string,
): Promise<SurfaceRow | null> {
  const rows = await db
    .select()
    .from(writingQuestionSurfaces)
    .where(
      and(
        eq(writingQuestionSurfaces.questionId, questionId),
        eq(writingQuestionSurfaces.surfaceType, surfaceType),
        eq(writingQuestionSurfaces.version, version),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertSurfaceRow(
  env: WorkerEnv,
  row: {
    questionId: string;
    surfaceType: SurfaceType;
    version: string;
    sourceHash: string;
    generatedAt: string;
    payloadJson: string;
  },
  expectedPrevious?: { sourceHash: string; generatedAt: string } | null,
  forceOverwrite = false,
): Promise<void> {
  const writeDb = createD1Client(env.DB, 'first-primary');
  const target = [
    writingQuestionSurfaces.questionId,
    writingQuestionSurfaces.surfaceType,
    writingQuestionSurfaces.version,
  ];

  if (forceOverwrite) {
    await writeDb
      .insert(writingQuestionSurfaces)
      .values(row)
      .onConflictDoUpdate({
        target,
        set: {
          sourceHash: row.sourceHash,
          generatedAt: row.generatedAt,
          payloadJson: row.payloadJson,
        },
      });
    return;
  }

  if (expectedPrevious == null) {
    await writeDb
      .insert(writingQuestionSurfaces)
      .values(row)
      .onConflictDoNothing({ target });
    return;
  }

  await writeDb
    .insert(writingQuestionSurfaces)
    .values(row)
    .onConflictDoUpdate({
      target,
      set: {
        sourceHash: row.sourceHash,
        generatedAt: row.generatedAt,
        payloadJson: row.payloadJson,
      },
      setWhere: and(
        eq(writingQuestionSurfaces.sourceHash, expectedPrevious.sourceHash),
        eq(writingQuestionSurfaces.generatedAt, expectedPrevious.generatedAt),
      ),
    });
}

export async function completeLearningChat(
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  messages: DomainChatMessageParam[],
  maxTokens: number,
): Promise<ChatCompletionResult> {
  if (deps?.completeChat) {
    const model = env.LEARNING_CONTENT_MODEL?.trim() || LEARNING_CONTENT_DEFAULT_MODEL;
    const baseURL = env.LEARNING_CONTENT_BASE_URL?.trim() || env.OPENAI_BASE_URL?.trim() || undefined;
    return deps.completeChat({ model, messages, maxTokens, baseURL }, env);
  }

  const runtime = resolveLearningContentRuntime({
    get: <T = string>(key: string) => env[key as keyof WorkerEnv] as T | undefined,
  });
  const openai = createWorkerOpenAi({
    apiKey: runtime.apiKey,
    baseURL: runtime.baseURL,
    fetchFn: deps?.fetchFn,
  });
  const params = buildLearningContentCompletionParams({
    model: runtime.model,
    messages,
    maxTokens,
    baseURL: runtime.baseURL,
  });
  const response = await openai.chat.completions.create(
    params as unknown as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,
  );
  return {
    content: response.choices[0]?.message?.content ?? '',
    finishReason: response.choices[0]?.finish_reason ?? null,
  };
}
