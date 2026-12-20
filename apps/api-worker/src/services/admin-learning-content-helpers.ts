import {
  GUIDE_SCHEMA_VERSION,
  type AdminSurfaceCascade,
  type SampleEssaySection,
} from '@writebuddy/contracts';
import {
  IELTS_WRITING_FRAMEWORK_VERSION,
  isCachedWritingGuideCurrent,
  normalizeSampleEssaySections,
  type IeltsWritingTask,
} from '@writebuddy/domain';
import {
  COLLOCATION_PROMPT_VERSION,
  toCurrentCollocationGroups,
} from './collocation-surface';
import type { SurfaceRow } from './learning-content-ai';
import { computeSampleSourceHash, parseJsonSafe } from './sample-essay-anchors';
import {
  isTask1SurfaceStampCurrent,
  parseVisualInventoryJson,
} from './surface-task1-guard';
import type { WritingQuestionRow } from './writing-questions-service';

export function pickLatestSurface(
  surfaces: SurfaceRow[],
  surfaceType: string,
  preferredVersion?: string,
): SurfaceRow | null {
  const matches = surfaces.filter((s) => s.surfaceType === surfaceType);
  if (matches.length === 0) return null;
  if (preferredVersion) {
    const exact = matches.find((s) => s.version === preferredVersion);
    if (exact) return exact;
  }
  return [...matches].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0] ?? null;
}

export function extractPayloadField(payloadJson: string, key: string): unknown {
  const parsed = parseJsonSafe(payloadJson);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
  return (parsed as Record<string, unknown>)[key];
}

export function tryNormalizeSampleSections(
  task: string,
  sections: unknown,
): SampleEssaySection[] | null {
  if (!Array.isArray(sections)) return null;
  try {
    return normalizeSampleEssaySections(task, sections);
  } catch {
    return null;
  }
}

export function computeQuestionSampleSourceHash(
  question: WritingQuestionRow,
  surfaces: SurfaceRow[],
): string {
  const task = question.task as IeltsWritingTask;
  const inventory = parseVisualInventoryJson(question.visualInventoryJson);
  const guideRow = surfaces.find(
    (s) => s.surfaceType === 'writing_guide' && s.version === GUIDE_SCHEMA_VERSION,
  );
  const collRow = surfaces.find(
    (s) => s.surfaceType === 'collocations' && s.version === COLLOCATION_PROMPT_VERSION,
  );

  return computeSampleSourceHash(
    question,
    task,
    parseJsonSafe(guideRow?.payloadJson),
    parseJsonSafe(collRow?.payloadJson),
    inventory,
  );
}

export function resolveAdminSurfaceValidity(
  question: WritingQuestionRow,
  versionMatches: boolean,
  surfaceSourceHash: string | undefined,
): 'current' | 'stale' {
  if (!versionMatches) return 'stale';
  if (question.task !== 'task1') return 'current';
  const inventory = parseVisualInventoryJson(question.visualInventoryJson);
  return isTask1SurfaceStampCurrent(question, inventory, surfaceSourceHash)
    ? 'current'
    : 'stale';
}

export function computeAdminSurfaceFlags(
  question: WritingQuestionRow,
  surfaces: SurfaceRow[],
): {
  hasWritingGuide: boolean;
  hasCollocations: boolean;
  hasSampleEssay: boolean;
} {
  const guideRow = pickLatestSurface(surfaces, 'writing_guide', GUIDE_SCHEMA_VERSION);
  const collRow = pickLatestSurface(surfaces, 'collocations', COLLOCATION_PROMPT_VERSION);
  const sampleRow = pickLatestSurface(surfaces, 'sample_essay', IELTS_WRITING_FRAMEWORK_VERSION);
  const inventory = parseVisualInventoryJson(question.visualInventoryJson);

  const guideSections = guideRow ? extractPayloadField(guideRow.payloadJson, 'sections') : undefined;
  const hasWritingGuide = Boolean(
    guideRow &&
      guideRow.version === GUIDE_SCHEMA_VERSION &&
      isCachedWritingGuideCurrent(question.task, guideSections) &&
      isTask1SurfaceStampCurrent(question, inventory, guideRow.sourceHash),
  );

  const collGroups = collRow ? extractPayloadField(collRow.payloadJson, 'groups') : undefined;
  const hasCollocations = Boolean(
    collRow &&
      collRow.version === COLLOCATION_PROMPT_VERSION &&
      toCurrentCollocationGroups(collGroups) !== null &&
      isTask1SurfaceStampCurrent(question, inventory, collRow.sourceHash),
  );

  let hasSampleEssay = false;
  if (sampleRow && sampleRow.version === IELTS_WRITING_FRAMEWORK_VERSION) {
    const sections = extractPayloadField(sampleRow.payloadJson, 'sections');
    const normalized = tryNormalizeSampleSections(question.task, sections);
    if (normalized) {
      hasSampleEssay = sampleRow.sourceHash === computeQuestionSampleSourceHash(question, surfaces);
    }
  }

  return { hasWritingGuide, hasCollocations, hasSampleEssay };
}

export function computeAdminSampleEssayCascade(
  question: WritingQuestionRow,
  surfaces: SurfaceRow[],
): AdminSurfaceCascade {
  const frameworkRow = surfaces.find(
    (s) => s.surfaceType === 'sample_essay' && s.version === IELTS_WRITING_FRAMEWORK_VERSION,
  );
  if (frameworkRow) {
    const sections = extractPayloadField(frameworkRow.payloadJson, 'sections');
    if (tryNormalizeSampleSections(question.task, sections) !== null) {
      const stale = frameworkRow.sourceHash !== computeQuestionSampleSourceHash(question, surfaces);
      return {
        sampleEssayStale: stale,
        publicWillLazyRegenerate: stale && question.status === 'published',
      };
    }
  }

  const legacyRow = surfaces.find(
    (s) => s.surfaceType === 'sample_essay' && s.version !== IELTS_WRITING_FRAMEWORK_VERSION,
  );
  if (legacyRow) {
    const sections = extractPayloadField(legacyRow.payloadJson, 'sections');
    if (tryNormalizeSampleSections(question.task, sections) !== null) {
      return {
        sampleEssayStale: true,
        publicWillLazyRegenerate: question.status === 'published',
      };
    }
  }

  return { sampleEssayStale: false, publicWillLazyRegenerate: false };
}
