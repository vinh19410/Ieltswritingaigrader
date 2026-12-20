import {
  GUIDE_SCHEMA_VERSION,
  writingGuideResponseSchema,
  type WritingGuideResponse,
} from '@writebuddy/contracts';
import { toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  buildWritingGuideMessages,
  isCachedWritingGuideCurrent,
  runValidatedWritingGeneration,
  serializeVisualInventoryForPrompt,
  validateGeneratedWritingGuide,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import {
  completeLearningChat,
  readSurfaceRow,
  upsertSurfaceRow,
  type SurfaceGenerateOptions,
} from './learning-content-ai';
import {
  isTask1SurfaceStampCurrent,
  requireTask1VisualInventory,
} from './surface-task1-guard';
import {
  findPublishedQuestionRow,
  findQuestionRowById,
} from './writing-questions-service';

const MAX_COMPLETION_TOKENS = 12_000;

function extractCachedSections(payloadJson: string): unknown {
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (typeof parsed === 'object' && parsed !== null && 'sections' in parsed) {
      return (parsed as { sections: unknown }).sections;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function getOrGenerateWritingGuide(
  readDb: WriteBuddyD1Db,
  env: WorkerEnv,
  questionId: string,
  deps?: WorkerDeps,
  options?: SurfaceGenerateOptions,
): Promise<WritingGuideResponse | null> {
  const question = options?.allowUnpublished
    ? await findQuestionRowById(readDb, questionId)
    : await findPublishedQuestionRow(readDb, questionId);
  if (!question) return null;
  if (question.task !== 'task1' && question.task !== 'task2') {
    throw new Error(`Unsupported writing task "${question.task}"`);
  }

  const inventory = requireTask1VisualInventory(question);
  const cached = await readSurfaceRow(readDb, questionId, 'writing_guide', GUIDE_SCHEMA_VERSION);

  if (cached && !options?.force) {
    const cachedSections = extractCachedSections(cached.payloadJson);
    const visualStampOk = isTask1SurfaceStampCurrent(question, inventory, cached.sourceHash);

    if (visualStampOk && isCachedWritingGuideCurrent(question.task, cachedSections)) {
      const parsed = writingGuideResponseSchema.safeParse({
        questionId,
        sections: cachedSections,
        generatedAt: cached.generatedAt,
        version: GUIDE_SCHEMA_VERSION,
      });
      if (parsed.success) return parsed.data;
    }
  }

  const visualInventoryText =
    question.task === 'task1' && inventory
      ? serializeVisualInventoryForPrompt(inventory)
      : undefined;

  let lastFinishReason: string | null | undefined;
  const { value: sections } = await runValidatedWritingGeneration({
    callModel: async ({ attemptKind, previousIssues }) => {
      const messages = buildWritingGuideMessages(
        {
          task: question.task,
          type: question.type,
          prompt: question.promptText,
          imageUrl: question.task === 'task1' ? undefined : question.sourceImageUrl ?? undefined,
        },
        attemptKind === 'repair' ? previousIssues : [],
        { visualInventoryText },
      );
      const completion = await completeLearningChat(env, deps, messages, MAX_COMPLETION_TOKENS);
      lastFinishReason = completion.finishReason;
      return completion.content;
    },
    validate: (text) => {
      const result = validateGeneratedWritingGuide(question.task, text);
      if (result.ok) return { ok: true as const, value: result.sections };
      const issues =
        lastFinishReason === 'length' && !result.issues.includes('truncated')
          ? ['truncated', ...result.issues]
          : result.issues;
      return { ok: false as const, issues };
    },
  });

  const generatedAt = toUtcIso24(deps?.now ? deps.now() : new Date());
  const sourceHash =
    question.task === 'task1' && inventory ? inventory.imageContentHash : question.contentHash;

  await upsertSurfaceRow(
    env,
    {
      questionId,
      surfaceType: 'writing_guide',
      version: GUIDE_SCHEMA_VERSION,
      sourceHash,
      generatedAt,
      payloadJson: JSON.stringify({ sections }),
    },
    cached ? { sourceHash: cached.sourceHash, generatedAt: cached.generatedAt } : null,
    Boolean(options?.force),
  );

  return writingGuideResponseSchema.parse({
    questionId,
    sections,
    generatedAt,
    version: GUIDE_SCHEMA_VERSION,
  });
}
