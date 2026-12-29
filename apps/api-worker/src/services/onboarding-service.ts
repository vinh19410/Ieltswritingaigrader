import { HTTPException } from 'hono/http-exception';
import OpenAI from 'openai';
import {
  entryTestResponseSchema,
  type CompleteOnboardingRequest,
  type EntryTestResponse,
  type OnboardingStatus,
} from '@writebuddy/contracts';
import { aiUsageLogs, toUtcIso24, userSettings, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { buildEntryTestPrompt } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import type { ChatCompletionResult, WorkerDeps } from '../types';
import { redactApiKey } from '../workflows/grading-rewrite-openai';
import { getUserSettings } from './user-settings-service';

const ENTRY_TEST_DEFAULT_MODEL = 'gpt-6-luna';
const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const ENTRY_TEST_MAX_TOKENS = 6000;
const ENTRY_TEST_ERROR = 'Entry test grading failed. Please try again later.';

export function applyEntryTestDeduction(rawBand: number): number {
  const deduction = rawBand > 6.0 ? 1.0 : 0.5;
  const floored = Math.max(4.0, rawBand - deduction);
  return Math.round(floored * 2) / 2;
}

export async function getOnboardingStatus(
  db: WriteBuddyD1Db,
  userId: string,
): Promise<OnboardingStatus> {
  const settings = await getUserSettings(db, userId);
  return {
    completed: settings.onboardingCompleted,
    currentBand: settings.currentBand,
    targetBand: settings.targetBand,
  };
}

export async function completeOnboarding(
  db: WriteBuddyD1Db,
  userId: string,
  data: CompleteOnboardingRequest,
  now: Date = new Date(),
): Promise<void> {
  const updatedAt = toUtcIso24(now);
  const onboardingJson = JSON.stringify({ source: data.source, completedAt: updatedAt });

  await db
    .insert(userSettings)
    .values({
      userId,
      currentBand: data.currentBand,
      targetBand: data.targetBand,
      emailGradingPdf: 1,
      onboardingCompleted: 1,
      onboardingJson,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        currentBand: data.currentBand,
        targetBand: data.targetBand,
        onboardingCompleted: 1,
        onboardingJson,
        updatedAt,
      },
    });
}

export async function skipOnboarding(
  db: WriteBuddyD1Db,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const updatedAt = toUtcIso24(now);
  const onboardingJson = JSON.stringify({ skipped: true, skippedAt: updatedAt });

  await db
    .insert(userSettings)
    .values({
      userId,
      targetBand: null,
      currentBand: null,
      emailGradingPdf: 1,
      onboardingCompleted: 1,
      onboardingJson,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { onboardingCompleted: 1, onboardingJson, updatedAt },
    });
}

async function runEntryTestCompletion(
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  model: string,
  system: string,
  user: string,
): Promise<ChatCompletionResult> {
  const baseURL = env.OPENAI_BASE_URL?.trim() || undefined;
  const messages = [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: user },
  ];
  if (deps?.completeChat) {
    return deps.completeChat({ model, messages, maxTokens: ENTRY_TEST_MAX_TOKENS, baseURL }, env);
  }
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');

  const openai = new OpenAI({
    apiKey,
    baseURL: baseURL ?? OFFICIAL_OPENAI_BASE_URL,
    timeout: 25_000,
  });
  const response = await openai.chat.completions.create({
    model,
    messages,
    response_format: { type: 'json_object' },
    max_completion_tokens: ENTRY_TEST_MAX_TOKENS,
  }).catch((error: unknown) => {
    throw redactApiKey(error, apiKey);
  });
  return {
    content: response.choices[0]?.message?.content ?? '',
    finishReason: response.choices[0]?.finish_reason ?? null,
    usage: {
      promptTokens: response.usage?.prompt_tokens ?? 0,
      completionTokens: response.usage?.completion_tokens ?? 0,
      totalTokens: response.usage?.total_tokens ?? 0,
    },
  };
}

async function logEntryTestUsage(
  db: WriteBuddyD1Db,
  userId: string,
  model: string,
  createdAt: string,
  usage: { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined,
  error: string | null,
): Promise<void> {
  try {
    await db.insert(aiUsageLogs).values({
      id: crypto.randomUUID(),
      userId,
      type: 'entry-test',
      referenceId: null,
      model,
      promptTokens: usage?.promptTokens ?? 0,
      completionTokens: usage?.completionTokens ?? 0,
      totalTokens: usage?.totalTokens ?? 0,
      error,
      createdAt,
    });
  } catch (err) {
    console.warn('[onboarding] ai_usage_logs write failed:', err instanceof Error ? err.message : String(err));
  }
}

export async function gradeEntryTest(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  content: string,
  userId: string,
): Promise<EntryTestResponse> {
  const { system, user } = buildEntryTestPrompt(content);
  const model = env.OPENAI_MODEL?.trim() || ENTRY_TEST_DEFAULT_MODEL;
  const createdAt = toUtcIso24(deps?.now ? deps.now() : new Date());

  let aiText: string;
  try {
    const res = await runEntryTestCompletion(env, deps, model, system, user);
    aiText = res.content ?? '';
    await logEntryTestUsage(db, userId, model, createdAt, res.usage, null);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await logEntryTestUsage(db, userId, model, createdAt, undefined, message);
    throw new HTTPException(500, { message: ENTRY_TEST_ERROR });
  }

  let parsed: unknown;
  try {
    parsed = aiText ? JSON.parse(aiText) : null;
  } catch {
    throw new HTTPException(500, { message: ENTRY_TEST_ERROR });
  }

  const validated = entryTestResponseSchema.safeParse(parsed);
  if (!validated.success) throw new HTTPException(500, { message: ENTRY_TEST_ERROR });

  return {
    estimatedBand: applyEntryTestDeduction(validated.data.estimatedBand),
    feedback: validated.data.feedback,
  };
}
