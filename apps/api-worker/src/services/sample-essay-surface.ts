import {
  GUIDE_SCHEMA_VERSION,
  sampleEssayResponseSchema,
  type SampleEssayResponse,
} from '@writebuddy/contracts';
import { toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  buildSampleEssayMessages,
  countVerbatimCollocationUsage,
  IELTS_WRITING_FRAMEWORK_VERSION,
  parseGeneratedSampleEssay,
  runValidatedWritingGeneration,
  serializeVisualInventoryForPrompt,
  validateConfiguredMultimodalSource,
  type IeltsWritingTask,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import { COLLOCATION_PROMPT_VERSION } from './collocation-surface';
import {
  completeLearningChat,
  readSurfaceRow,
  upsertSurfaceRow,
  type SurfaceGenerateOptions,
} from './learning-content-ai';
import {
  buildSampleEssayAnchors,
  computeSampleSourceHash,
  ensureSampleEssayDependencies,
  parseJsonSafe,
  tryParseCachedSampleEssay,
} from './sample-essay-anchors';
import { requireTask1VisualInventory } from './surface-task1-guard';
import {
  findPublishedQuestionRow,
  findQuestionRowById,
} from './writing-questions-service';

const MAX_COMPLETION_TOKENS = 8_000;
const MIN_VERBATIM_COLLOCATIONS = 3;

export async function getOrGenerateSampleEssay(
  readDb: WriteBuddyD1Db,
  env: WorkerEnv,
  questionId: string,
  deps?: WorkerDeps,
  options?: SurfaceGenerateOptions,
): Promise<SampleEssayResponse | null> {
  const question = options?.allowUnpublished
    ? await findQuestionRowById(readDb, questionId)
    : await findPublishedQuestionRow(readDb, questionId);
  if (!question) return null;
  if (question.task !== 'task1' && question.task !== 'task2') {
    throw new Error(`Unsupported writing task "${question.task}"`);
  }

  const task: IeltsWritingTask = question.task;
  const inventory = requireTask1VisualInventory(question);

  const [initialSample, initialGuide, initialCollocations] = await Promise.all([
    readSurfaceRow(readDb, questionId, 'sample_essay', IELTS_WRITING_FRAMEWORK_VERSION),
    readSurfaceRow(readDb, questionId, 'writing_guide', GUIDE_SCHEMA_VERSION),
    readSurfaceRow(readDb, questionId, 'collocations', COLLOCATION_PROMPT_VERSION),
  ]);

  const initialSourceHash = computeSampleSourceHash(
    question,
    task,
    parseJsonSafe(initialGuide?.payloadJson),
    parseJsonSafe(initialCollocations?.payloadJson),
    inventory,
  );
  const initialHit = !options?.force
    ? tryParseCachedSampleEssay(task, questionId, initialSample, initialSourceHash)
    : null;
  if (initialHit) return initialHit;

  const latest = await ensureSampleEssayDependencies(
    readDb,
    env,
    question,
    task,
    inventory,
    { sample: initialSample, guide: initialGuide, collocations: initialCollocations },
    deps,
    options,
  );
  if (!latest) return null;

  const guidePayload = parseJsonSafe(latest.guide?.payloadJson);
  const collocationPayload = parseJsonSafe(latest.collocations?.payloadJson);
  const sourceHash = computeSampleSourceHash(
    question,
    task,
    guidePayload,
    collocationPayload,
    inventory,
  );
  const cachedAfterDeps = !options?.force
    ? tryParseCachedSampleEssay(task, questionId, latest.sample, sourceHash)
    : null;
  if (cachedAfterDeps) return cachedAfterDeps;

  const anchors = buildSampleEssayAnchors(guidePayload, collocationPayload);
  const phrases =
    anchors.collocations?.groups.flatMap((group) => group.items.map((item) => item.phrase)) ?? [];
  const visualInventoryText =
    task === 'task1' && inventory ? serializeVisualInventoryForPrompt(inventory) : undefined;
  const imageUrl =
    task === 'task1' || !question.sourceImageUrl
      ? undefined
      : (() => {
          const policy = validateConfiguredMultimodalSource(question.sourceImageUrl, {
            configuredHosts: env.SAMPLE_ESSAY_IMAGE_HOSTS,
            defaultHosts: ['cms.youpass.vn'],
            r2PublicUrl: env.R2_PUBLIC_URL,
          });
          return policy.ok ? policy.url : undefined;
        })();

  const { value: sections } = await runValidatedWritingGeneration({
    callModel: async ({ attemptKind, previousIssues }) => {
      const messages = buildSampleEssayMessages(
        {
          task,
          type: question.type,
          prompt: question.promptText,
          title: question.title,
          imageUrl: question.sourceImageUrl ?? undefined,
        },
        imageUrl,
        attemptKind === 'repair' ? previousIssues : [],
        anchors,
        visualInventoryText,
      );
      const completion = await completeLearningChat(env, deps, messages, MAX_COMPLETION_TOKENS);
      return completion.content;
    },
    validate: (text) => {
      const result = parseGeneratedSampleEssay(task, text);
      if (!result.ok) return { ok: false as const, issues: result.issues };
      if (
        phrases.length > 0 &&
        countVerbatimCollocationUsage(result.sections, phrases) < MIN_VERBATIM_COLLOCATIONS
      ) {
        return { ok: false as const, issues: ['collocation_usage'] };
      }
      return { ok: true as const, value: result.sections };
    },
  });

  const generatedAt = toUtcIso24(deps?.now ? deps.now() : new Date());
  await upsertSurfaceRow(
    env,
    {
      questionId,
      surfaceType: 'sample_essay',
      version: IELTS_WRITING_FRAMEWORK_VERSION,
      sourceHash,
      generatedAt,
      payloadJson: JSON.stringify({ sections }),
    },
    latest.sample
      ? { sourceHash: latest.sample.sourceHash, generatedAt: latest.sample.generatedAt }
      : null,
    Boolean(options?.force),
  );

  return sampleEssayResponseSchema.parse({
    questionId,
    sections,
    generatedAt,
  });
}
