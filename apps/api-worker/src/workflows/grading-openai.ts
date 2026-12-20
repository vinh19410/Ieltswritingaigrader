import {
  alignGrammarErrorsToEssay,
  type EssaySubmission,
} from '@writebuddy/contracts';
import {
  applyErrorCriterionDerivation,
  buildGradingPrompt,
  buildWordCountWarning,
  calculateOverallBand,
  dedupeAlignedGrammarErrors,
  parseValidatedGradingResponse,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import { countEssayWords } from './grading-id';
import {
  createZeroRetryOpenAi,
  DEFAULT_GRADING_MODEL,
  runRewriteOpenAi,
  type OpenAiOnlyEnv,
} from './grading-rewrite-openai';
import type {
  LoadedGradingInput,
  OpenAiStepOutput,
  SingleGradedPayload,
  TokenUsageSummary,
} from './grading-types';

const GRADING_MAX_COMPLETION_TOKENS = 12_000;

function resolveGradingModel(task: EssaySubmission['task'], env: OpenAiOnlyEnv): string {
  const shared = env.OPENAI_MODEL?.trim() || DEFAULT_GRADING_MODEL;
  return task === 'task1' ? env.OPENAI_MODEL_TASK1?.trim() || shared : shared;
}

async function runSingleGradingOpenAi(
  essay: EssaySubmission,
  env: OpenAiOnlyEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'gradeWithOpenAi'>,
): Promise<SingleGradedPayload> {
  const { system, user } = buildGradingPrompt(essay.task, essay.type, essay.question, essay.content);
  const model = resolveGradingModel(essay.task, env);

  let aiText: string;
  let finishReason: string | null;
  let usage: TokenUsageSummary;

  if (deps?.gradeWithOpenAi) {
    const mocked = await deps.gradeWithOpenAi({ essay, model, system, user }, env as WorkerEnv);
    aiText = mocked.content;
    finishReason = mocked.finishReason;
    usage = mocked.usage;
  } else {
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw new Error('OPENAI_API_KEY is required');
    const client = createZeroRetryOpenAi(apiKey, env.OPENAI_BASE_URL, deps);
    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: GRADING_MAX_COMPLETION_TOKENS,
    });
    const choice = response.choices[0];
    aiText = choice?.message?.content ?? '';
    finishReason = choice?.finish_reason ?? null;
    usage = {
      model,
      promptTokens: response.usage?.prompt_tokens ?? 0,
      completionTokens: response.usage?.completion_tokens ?? 0,
      totalTokens: response.usage?.total_tokens ?? 0,
    };
  }

  const parsed = parseValidatedGradingResponse({
    aiText,
    finishReason,
    completionTokens: usage.completionTokens,
    task: essay.task,
    isFinalAttempt: true,
    learnerInput: { essay: essay.content, question: essay.question },
  });

  const aligned = alignGrammarErrorsToEssay(essay.content, parsed.data.errors);
  const derived = applyErrorCriterionDerivation(aligned, essay.task);
  const deduped = dedupeAlignedGrammarErrors(derived);

  const overallBand = calculateOverallBand({
    taskResponse: parsed.data.taskResponse.band,
    coherenceCohesion: parsed.data.coherenceCohesion.band,
    lexicalResource: parsed.data.lexicalResource.band,
    grammaticalRange: parsed.data.grammaticalRange.band,
  });

  const wordCount = countEssayWords(essay.content);
  buildWordCountWarning(essay.task, wordCount);

  return {
    validated: { ...parsed.data, errors: deduped },
    overallBand,
    wordCount,
    usage,
    ...(parsed.taskResponseDegrade ? { degradeError: parsed.taskResponseDegrade.usageError } : {}),
  };
}

/**
 * Step 2 (`call-openai`): ZERO D1 calls by construction (`env` omits `DB`).
 */
export async function runCallOpenAiStep(
  loaded: LoadedGradingInput,
  env: OpenAiOnlyEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'gradeWithOpenAi' | 'rewriteWithOpenAi'>,
): Promise<OpenAiStepOutput> {
  if (loaded.kind === 'rewrite') {
    if (loaded.cachedRewrite) {
      return { kind: 'rewrite', rewrite: loaded.cachedRewrite, usage: null, fromCache: true };
    }
    const { rewrite, usage } = await runRewriteOpenAi(loaded, env, deps);
    return { kind: 'rewrite', rewrite, usage, fromCache: false };
  }

  if (loaded.kind !== 'full_test') {
    const graded = await runSingleGradingOpenAi(loaded.essay, env, deps);
    return { kind: loaded.kind, graded };
  }

  const hasTask1 = loaded.task1.content.trim().length > 0;
  const hasTask2 = loaded.task2.content.trim().length > 0;

  const task1Graded = hasTask1 ? await runSingleGradingOpenAi(loaded.task1, env, deps) : null;
  if (!hasTask2) {
    return { kind: 'full_test', task1Graded, task2Graded: null };
  }

  try {
    const task2Graded = await runSingleGradingOpenAi(loaded.task2, env, deps);
    return { kind: 'full_test', task1Graded, task2Graded };
  } catch (err) {
    if (task1Graded) {
      return {
        kind: 'full_test',
        task1Graded,
        task2Graded: null,
        task2Error: 'Task 2 grading failed. Please retry Task 2 from the results screen.',
      };
    }
    throw err;
  }
}
