import { HTTPException } from 'hono/http-exception';
import {
  LEARN_DRAFT_MIN_WORDS,
  countLearnWords,
  getLearnTaskDrafts,
  isLearnStepUnlocked,
  type GeneratedLearnDraftFeedback,
  type LearnDraft,
  type LearnTaskId,
  type SubmitLearnDraftRequest,
} from '@writebuddy/contracts';
import { aiUsageLogs, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { buildLearnDraftPrompt } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../env';
import type { ChatCompletionResult, WorkerDeps } from '../types';
import { createWorkerOpenAi } from '../utils/openai-client';
import { readLearnDraftFeedback } from './learn-draft-feedback';
import { claimLearnDraft, dropLearnDraftClaim, finishLearnDraft } from './learn-draft-store';
import { getLearnModuleState } from './learn-progress-service';
import {
  getUtcQuotaWindow,
  reserveSlots,
  resolveDailyCapForUser,
  resolveFreeDailyLimit,
  type ReserveSlotsResult,
} from './quota-atomic';

const DEFAULT_MODEL = 'gpt-6-luna';
const MAX_TOKENS = 6000;
/** A closed tab leaves the Worker 30 seconds to finish and give the grading back. */
const AI_TIMEOUT_MS = 28_000;

export type LearnDraftOutcome =
  | { status: 'graded'; draft: LearnDraft; quota: ReserveSlotsResult | null }
  | { status: 'grading' }
  | { status: 'quota_exceeded'; quota: ReserveSlotsResult };

function sameWork(draft: LearnDraft, request: SubmitLearnDraftRequest): boolean {
  return (
    draft.content === request.content &&
    JSON.stringify(draft.paraphrases) === JSON.stringify(request.paraphrases ?? [])
  );
}

async function askAi(
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  model: string,
  prompt: { system: string; user: string },
): Promise<ChatCompletionResult> {
  const baseURL = env.OPENAI_BASE_URL?.trim() || undefined;
  const messages = [
    { role: 'system' as const, content: prompt.system },
    { role: 'user' as const, content: prompt.user },
  ];
  if (deps?.completeChat) return deps.completeChat({ model, messages, maxTokens: MAX_TOKENS, baseURL }, env);

  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');
  const openai = createWorkerOpenAi({ apiKey, baseURL, timeout: AI_TIMEOUT_MS, maxRetries: 0 });
  const response = await openai.chat.completions.create({
    model,
    messages,
    response_format: { type: 'json_object' },
    max_completion_tokens: MAX_TOKENS,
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

/** A schema error lists the offending values, which may quote the learner. */
function describeAiError(err: unknown): string {
  if (err instanceof SyntaxError || (err instanceof Error && err.name === 'ZodError')) return 'invalid AI answer';
  return err instanceof Error ? err.message : String(err);
}

async function logUsage(
  db: WriteBuddyD1Db,
  entry: {
    userId: string;
    draftId: string;
    model: string;
    createdAt: string;
    usage?: ChatCompletionResult['usage'];
    error: string | null;
  },
): Promise<void> {
  try {
    await db.insert(aiUsageLogs).values({
      id: crypto.randomUUID(),
      userId: entry.userId,
      type: 'learn-draft',
      referenceId: entry.draftId,
      model: entry.model,
      promptTokens: entry.usage?.promptTokens ?? 0,
      completionTokens: entry.usage?.completionTokens ?? 0,
      totalTokens: entry.usage?.totalTokens ?? 0,
      error: entry.error,
      createdAt: entry.createdAt,
    });
  } catch (err) {
    console.warn('[learn] ai_usage_logs write failed:', err instanceof Error ? err.message : String(err));
  }
}

/**
 * Grades one draft of a course task and stores it. Costs one of the day's gradings, which is given
 * back whenever no draft comes out of it. The draft is claimed in D1 first, so sending it again
 * while it is being graded neither costs a second grading nor asks the AI twice.
 */
export async function gradeLearnDraft(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  userId: string,
  taskId: LearnTaskId,
  request: SubmitLearnDraftRequest,
): Promise<LearnDraftOutcome> {
  const now = deps?.now ? deps.now() : new Date();
  const paraphrases = request.paraphrases ?? [];
  const wordCount = countLearnWords(request.content);
  if (wordCount < LEARN_DRAFT_MIN_WORDS) {
    throw new HTTPException(400, { message: `Write at least ${LEARN_DRAFT_MIN_WORDS} words` });
  }
  if ((taskId === 'c1') !== (request.paraphrases !== undefined)) {
    throw new HTTPException(400, { message: 'Paraphrases belong to the first task only' });
  }

  const state = await getLearnModuleState(db, userId, now);
  if (!isLearnStepUnlocked(taskId, state)) {
    throw new HTTPException(409, { message: 'An earlier step is not finished yet' });
  }
  const earlier = getLearnTaskDrafts(state, taskId);
  const repeated = earlier.find((draft) => draft.draftNo === request.draftNo);
  if (repeated && sameWork(repeated, request)) return { status: 'graded', draft: repeated, quota: null };
  if (repeated || request.draftNo !== earlier.length + 1) {
    throw new HTTPException(409, { message: 'This draft number is already taken' });
  }

  const draftId = crypto.randomUUID();
  const createdAt = toUtcIso24(now);
  const isClaimed = await claimLearnDraft(db, {
    id: draftId,
    userId,
    taskId,
    draftNo: request.draftNo,
    content: request.content,
    paraphrasesJson: JSON.stringify(paraphrases),
    wordCount,
    quotaDateKey: getUtcQuotaWindow(now).dateKey,
    createdAt,
  });
  if (!isClaimed) return { status: 'grading' };

  let hasReservedSlot = false;
  try {
    const freeLimit = resolveFreeDailyLimit(env);
    const cap = await resolveDailyCapForUser(db, userId, now, freeLimit);
    const quota = await reserveSlots(db, userId, 1, cap, now, freeLimit);
    if (!quota.allowed) {
      await dropLearnDraftClaim(db, draftId, { hasReservedSlot });
      return { status: 'quota_exceeded', quota };
    }
    hasReservedSlot = true;

    const model = env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
    const prompt = buildLearnDraftPrompt({ taskId, content: request.content, paraphrases });
    let feedback: GeneratedLearnDraftFeedback;
    let usage: ChatCompletionResult['usage'];
    try {
      const answer = await askAi(env, deps, model, prompt);
      usage = answer.usage;
      feedback = readLearnDraftFeedback(answer.content, [request.content, ...paraphrases]);
    } catch (err) {
      await logUsage(db, { userId, draftId, model, createdAt, usage, error: describeAiError(err) });
      throw new HTTPException(502, { message: 'Grading failed. Please try again.' });
    }
    await logUsage(db, { userId, draftId, model, createdAt, usage, error: null });

    const draft = await finishLearnDraft(db, draftId, feedback);
    if (!draft) throw new HTTPException(409, { message: 'This draft is no longer being graded' });
    return { status: 'graded', draft, quota };
  } catch (err) {
    await dropLearnDraftClaim(db, draftId, { hasReservedSlot });
    throw err;
  }
}
