import {
  GUIDE_SCHEMA_VERSION,
  sampleEssayResponseSchema,
  type CollocationGroup,
  type GuideSection,
  type SampleEssayResponse,
} from '@writebuddy/contracts';
import { toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  buildSampleEssayMessages,
  countVerbatimCollocationUsage,
  createSampleSourceHash,
  IELTS_WRITING_FRAMEWORK_VERSION,
  normalizeSampleEssaySections,
  parseGeneratedSampleEssay,
  runValidatedWritingGeneration,
  serializeVisualInventoryForPrompt,
  validateConfiguredMultimodalSource,
  type IeltsWritingTask,
  type SampleEssayAnchors,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import { COLLOCATION_PROMPT_VERSION } from './collocation-surface';
import {
  completeLearningChat,
  readSurfaceRow,
  upsertSurfaceRow,
} from './learning-content-ai';
import {
  findPublishedQuestionRow,
  parseVisualInventoryJson,
} from './writing-questions-service';

const MAX_COMPLETION_TOKENS = 8_000;
const MIN_VERBATIM_COLLOCATIONS = 3;

function parseJsonSafe(raw: string | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function buildAnchors(guidePayload: unknown, collocationPayload: unknown): SampleEssayAnchors {
  const guideSections =
    typeof guidePayload === 'object' &&
    guidePayload !== null &&
    Array.isArray((guidePayload as { sections?: unknown }).sections)
      ? ((guidePayload as { sections: GuideSection[] }).sections)
      : undefined;

  const collocationGroups =
    typeof collocationPayload === 'object' &&
    collocationPayload !== null &&
    Array.isArray((collocationPayload as { groups?: unknown }).groups)
      ? ((collocationPayload as { groups: CollocationGroup[] }).groups)
      : undefined;

  return {
    guide: guideSections ? { sections: guideSections } : undefined,
    collocations:
      collocationGroups && collocationGroups.length > 0
        ? { groups: collocationGroups }
        : undefined,
  };
}

export async function getOrGenerateSampleEssay(
  readDb: WriteBuddyD1Db,
  env: WorkerEnv,
  questionId: string,
  deps?: WorkerDeps,
): Promise<SampleEssayResponse | null> {
  const question = await findPublishedQuestionRow(readDb, questionId);
  if (!question) return null;
  if (question.task !== 'task1' && question.task !== 'task2') {
    throw new Error(`Unsupported writing task "${question.task}"`);
  }

  const task: IeltsWritingTask = question.task;
  const inventory = parseVisualInventoryJson(question.visualInventoryJson);

  const [cachedSample, cachedGuide, cachedCollocations] = await Promise.all([
    readSurfaceRow(readDb, questionId, 'sample_essay', IELTS_WRITING_FRAMEWORK_VERSION),
    readSurfaceRow(readDb, questionId, 'writing_guide', GUIDE_SCHEMA_VERSION),
    readSurfaceRow(readDb, questionId, 'collocations', COLLOCATION_PROMPT_VERSION),
  ]);

  const guidePayload = parseJsonSafe(cachedGuide?.payloadJson);
  const collocationPayload = parseJsonSafe(cachedCollocations?.payloadJson);
  const sourceHash = createSampleSourceHash({
    task,
    type: question.type,
    prompt: question.promptText,
    imageUrl: question.sourceImageUrl ?? undefined,
    writingGuide: guidePayload,
    collocationSuggestions: collocationPayload,
    visualInventory: inventory,
  });

  if (cachedSample && cachedSample.sourceHash === sourceHash) {
    const raw = parseJsonSafe(cachedSample.payloadJson);
    const rawSections =
      typeof raw === 'object' && raw !== null && Array.isArray((raw as { sections?: unknown }).sections)
        ? (raw as { sections: unknown[] }).sections
        : null;
    if (rawSections) {
      try {
        const normalized = normalizeSampleEssaySections(task, rawSections);
        const parsed = sampleEssayResponseSchema.safeParse({
          questionId,
          sections: normalized,
          generatedAt: cachedSample.generatedAt,
        });
        if (parsed.success) return parsed.data;
      } catch {
        // Stale or malformed cached sections fall through to regeneration
      }
    }
  }

  const anchors = buildAnchors(guidePayload, collocationPayload);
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
    cachedSample
      ? { sourceHash: cachedSample.sourceHash, generatedAt: cachedSample.generatedAt }
      : null,
  );

  return sampleEssayResponseSchema.parse({
    questionId,
    sections,
    generatedAt,
  });
}
