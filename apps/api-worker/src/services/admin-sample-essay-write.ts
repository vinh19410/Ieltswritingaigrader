import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  AdminSampleEssayPatch,
  AdminSampleEssaySurfaceResponse,
} from '@writebuddy/contracts';
import { toUtcIso24, writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  IELTS_WRITING_FRAMEWORK_VERSION,
  normalizeSampleEssaySections,
  validateWritingStructure,
  type WritingParagraph,
  type WritingParagraphRole,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import {
  computeQuestionSampleSourceHash,
  extractPayloadField,
  tryNormalizeSampleSections,
} from './admin-learning-content-helpers';
import {
  LEARNING_SURFACE_NOT_FOUND,
  loadQuestionAndSurfaces,
  SurfaceValidationError,
} from './admin-learning-content-service';
import { upsertSurfaceRow } from './learning-content-ai';

export async function updateAdminSampleEssay(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  id: string,
  body: AdminSampleEssayPatch,
  now: Date = new Date(),
): Promise<AdminSampleEssaySurfaceResponse> {
  const { question, surfaces } = await loadQuestionAndSurfaces(db, id);
  const existing = surfaces.find(
    (s) => s.surfaceType === 'sample_essay' && s.version === IELTS_WRITING_FRAMEWORK_VERSION,
  );
  if (!existing) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  let sections;
  try {
    sections = normalizeSampleEssaySections(question.task, body.sections);
  } catch (err) {
    throw new SurfaceValidationError([err instanceof Error ? err.message : 'invalid_sections']);
  }

  const stored = tryNormalizeSampleSections(
    question.task,
    extractPayloadField(existing.payloadJson, 'sections'),
  );
  const contentChanged = stored === null || JSON.stringify(sections) !== JSON.stringify(stored);
  const currentHash = computeQuestionSampleSourceHash(question, surfaces);

  if (!contentChanged && existing.sourceHash === currentHash) {
    return {
      questionId: question.id,
      sections,
      generatedAt: existing.generatedAt,
      validity: 'current',
      source: 'framework',
    };
  }

  const nowIso = toUtcIso24(now);
  if (!contentChanged) {
    await upsertSurfaceRow(
      env,
      { ...existing, surfaceType: 'sample_essay', sourceHash: currentHash },
      null,
      true,
    );
    await db.update(writingQuestions).set({ updatedAt: nowIso }).where(eq(writingQuestions.id, id));
    return {
      questionId: question.id,
      sections,
      generatedAt: existing.generatedAt,
      validity: 'current',
      source: 'framework',
    };
  }

  const paragraphs: WritingParagraph[] = sections.map(({ id: secId, content }) => ({
    role: secId as WritingParagraphRole,
    content,
  }));
  const structure = validateWritingStructure({
    task: question.task as 'task1' | 'task2',
    paragraphs,
    generationMode: false,
  });
  if (structure.issues.length > 0) {
    throw new SurfaceValidationError(structure.issues.map((issue) => issue.code));
  }

  await upsertSurfaceRow(
    env,
    {
      questionId: question.id,
      surfaceType: 'sample_essay',
      version: IELTS_WRITING_FRAMEWORK_VERSION,
      sourceHash: currentHash,
      generatedAt: nowIso,
      payloadJson: JSON.stringify({ sections }),
    },
    null,
    true,
  );
  await db.update(writingQuestions).set({ updatedAt: nowIso }).where(eq(writingQuestions.id, id));

  return {
    questionId: question.id,
    sections,
    generatedAt: nowIso,
    validity: 'current',
    source: 'framework',
  };
}
