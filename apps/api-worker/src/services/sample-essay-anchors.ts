import {
  GUIDE_SCHEMA_VERSION,
  sampleEssayResponseSchema,
  type CollocationGroup,
  type GuideSection,
  type SampleEssayResponse,
} from '@writebuddy/contracts';
import { createD1Client, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  createSampleSourceHash,
  IELTS_WRITING_FRAMEWORK_VERSION,
  MISSING_TASK1_VISUAL_MESSAGE,
  normalizeSampleEssaySections,
  type IeltsWritingTask,
  type SampleEssayAnchors,
  type Task1VisualInventory,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import {
  COLLOCATION_PROMPT_VERSION,
  getOrGenerateCollocations,
} from './collocation-surface';
import {
  readSurfaceRow,
  type SurfaceGenerateOptions,
  type SurfaceRow,
} from './learning-content-ai';
import { isTask1SurfaceStampCurrent } from './surface-task1-guard';
import { getOrGenerateWritingGuide } from './writing-guide-surface';
import type { WritingQuestionRow } from './writing-questions-service';

export function parseJsonSafe(raw: string | undefined): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function buildSampleEssayAnchors(
  guidePayload: unknown,
  collocationPayload: unknown,
): SampleEssayAnchors {
  const guideSections =
    typeof guidePayload === 'object' &&
    guidePayload !== null &&
    Array.isArray((guidePayload as { sections?: unknown }).sections)
      ? (guidePayload as { sections: GuideSection[] }).sections
      : undefined;

  const collocationGroups =
    typeof collocationPayload === 'object' &&
    collocationPayload !== null &&
    Array.isArray((collocationPayload as { groups?: unknown }).groups)
      ? (collocationPayload as { groups: CollocationGroup[] }).groups
      : undefined;

  return {
    guide: guideSections ? { sections: guideSections } : undefined,
    collocations:
      collocationGroups && collocationGroups.length > 0
        ? { groups: collocationGroups }
        : undefined,
  };
}

export function computeSampleSourceHash(
  question: WritingQuestionRow,
  task: IeltsWritingTask,
  guidePayload: unknown,
  collocationPayload: unknown,
  inventory: Task1VisualInventory | undefined,
): string {
  return createSampleSourceHash({
    task,
    type: question.type,
    prompt: question.promptText,
    imageUrl: question.sourceImageUrl ?? undefined,
    writingGuide: guidePayload,
    collocationSuggestions: collocationPayload,
    visualInventory: inventory,
  });
}

export function tryParseCachedSampleEssay(
  task: IeltsWritingTask,
  questionId: string,
  cachedSample: SurfaceRow | null,
  sourceHash: string,
): SampleEssayResponse | null {
  if (!cachedSample || cachedSample.sourceHash !== sourceHash) return null;
  const raw = parseJsonSafe(cachedSample.payloadJson);
  const rawSections =
    typeof raw === 'object' && raw !== null && Array.isArray((raw as { sections?: unknown }).sections)
      ? (raw as { sections: unknown[] }).sections
      : null;
  if (!rawSections) return null;

  try {
    const normalized = normalizeSampleEssaySections(task, rawSections);
    const parsed = sampleEssayResponseSchema.safeParse({
      questionId,
      sections: normalized,
      generatedAt: cachedSample.generatedAt,
    });
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface SampleDependencyRows {
  sample: SurfaceRow | null;
  guide: SurfaceRow | null;
  collocations: SurfaceRow | null;
}

export async function ensureSampleEssayDependencies(
  readDb: WriteBuddyD1Db,
  env: WorkerEnv,
  question: WritingQuestionRow,
  task: IeltsWritingTask,
  inventory: Task1VisualInventory | undefined,
  initial: SampleDependencyRows,
  deps?: WorkerDeps,
  options?: SurfaceGenerateOptions,
): Promise<SampleDependencyRows | null> {
  const depOptions = options?.allowUnpublished
    ? { allowUnpublished: true, operatorUserId: options.operatorUserId }
    : undefined;
  const [guideResult, collocationResult] = await Promise.allSettled([
    getOrGenerateWritingGuide(readDb, env, question.id, deps, depOptions),
    getOrGenerateCollocations(readDb, env, question.id, deps, depOptions),
  ]);

  if (guideResult.status === 'rejected') throw guideResult.reason;
  if (guideResult.value === null) return null;
  if (task === 'task1' && collocationResult.status === 'rejected') {
    throw collocationResult.reason;
  }
  if (collocationResult.status === 'rejected') {
    console.warn(
      `[sample-essay questionId=${question.id}] Collocation generation failed; continuing without collocation anchor`,
      collocationResult.reason,
    );
  }

  const guideUnchanged =
    initial.guide !== null && guideResult.value.generatedAt === initial.guide.generatedAt;
  const collocationsUnchanged =
    (initial.collocations !== null &&
      collocationResult.status === 'fulfilled' &&
      collocationResult.value !== null &&
      collocationResult.value.generatedAt === initial.collocations.generatedAt) ||
    (initial.collocations === null && collocationResult.status === 'rejected');

  let latest: SampleDependencyRows = initial;
  if (!guideUnchanged || !collocationsUnchanged) {
    const primaryDb = createD1Client(env.DB, 'first-primary');
    const [sample, guide, collocations] = await Promise.all([
      readSurfaceRow(primaryDb, question.id, 'sample_essay', IELTS_WRITING_FRAMEWORK_VERSION),
      readSurfaceRow(primaryDb, question.id, 'writing_guide', GUIDE_SCHEMA_VERSION),
      readSurfaceRow(primaryDb, question.id, 'collocations', COLLOCATION_PROMPT_VERSION),
    ]);
    latest = { sample, guide, collocations };
  }

  if (
    task === 'task1' &&
    !isTask1SurfaceStampCurrent(question, inventory, latest.collocations?.sourceHash)
  ) {
    throw new Error(MISSING_TASK1_VISUAL_MESSAGE);
  }

  return latest;
}
