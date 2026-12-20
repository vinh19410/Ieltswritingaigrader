import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import {
  GUIDE_SCHEMA_VERSION,
  type AdminCollocationsSurfaceResponse,
  type AdminSampleEssaySurfaceResponse,
  type AdminWritingGuideSurfaceResponse,
} from '@writebuddy/contracts';
import { writingQuestionSurfaces, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  IELTS_WRITING_FRAMEWORK_VERSION,
  parseGeneratedWritingGuide,
} from '@writebuddy/domain';
import {
  computeQuestionSampleSourceHash,
  extractPayloadField,
  pickLatestSurface,
  resolveAdminSurfaceValidity,
  tryNormalizeSampleSections,
} from './admin-learning-content-helpers';
import {
  COLLOCATION_PROMPT_VERSION,
  toCurrentCollocationGroups,
} from './collocation-surface';
import type { SurfaceRow } from './learning-content-ai';
import { findQuestionRowById, type WritingQuestionRow } from './writing-questions-service';

export {
  updateAdminCollocations,
  updateAdminSampleEssay,
  updateAdminWritingGuide,
} from './admin-learning-content-writes';

export const LEARNING_SURFACE_NOT_FOUND = 'Writing question not found';

export class SurfaceValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super('Invalid body');
  }
}

export async function loadQuestionAndSurfaces(
  db: WriteBuddyD1Db,
  id: string,
): Promise<{ question: WritingQuestionRow; surfaces: SurfaceRow[] }> {
  const question = await findQuestionRowById(db, id);
  if (!question) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  const surfaces = await db
    .select()
    .from(writingQuestionSurfaces)
    .where(eq(writingQuestionSurfaces.questionId, id));

  return { question, surfaces };
}

export async function getAdminWritingGuide(
  db: WriteBuddyD1Db,
  id: string,
): Promise<AdminWritingGuideSurfaceResponse> {
  const { question, surfaces } = await loadQuestionAndSurfaces(db, id);
  const row = pickLatestSurface(surfaces, 'writing_guide', GUIDE_SCHEMA_VERSION);
  if (!row) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  const rawSections = extractPayloadField(row.payloadJson, 'sections');
  const parsed = parseGeneratedWritingGuide(question.task, JSON.stringify({ sections: rawSections }));
  if (!parsed.ok) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  return {
    questionId: question.id,
    sections: parsed.sections,
    generatedAt: row.generatedAt,
    version: row.version,
    validity: resolveAdminSurfaceValidity(question, row.version === GUIDE_SCHEMA_VERSION, row.sourceHash),
  };
}

export async function getAdminCollocations(
  db: WriteBuddyD1Db,
  id: string,
): Promise<AdminCollocationsSurfaceResponse> {
  const { question, surfaces } = await loadQuestionAndSurfaces(db, id);
  const row = pickLatestSurface(surfaces, 'collocations', COLLOCATION_PROMPT_VERSION);
  if (!row) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  const groups = toCurrentCollocationGroups(extractPayloadField(row.payloadJson, 'groups'));
  if (!groups) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  return {
    questionId: question.id,
    groups,
    generatedAt: row.generatedAt,
    validity: resolveAdminSurfaceValidity(
      question,
      row.version === COLLOCATION_PROMPT_VERSION,
      row.sourceHash,
    ),
  };
}

export async function getAdminSampleEssay(
  db: WriteBuddyD1Db,
  id: string,
): Promise<AdminSampleEssaySurfaceResponse> {
  const { question, surfaces } = await loadQuestionAndSurfaces(db, id);
  const fwRow = surfaces.find(
    (s) => s.surfaceType === 'sample_essay' && s.version === IELTS_WRITING_FRAMEWORK_VERSION,
  );
  if (fwRow) {
    const sections = tryNormalizeSampleSections(
      question.task,
      extractPayloadField(fwRow.payloadJson, 'sections'),
    );
    if (sections) {
      const currentHash = computeQuestionSampleSourceHash(question, surfaces);
      return {
        questionId: question.id,
        sections,
        generatedAt: fwRow.generatedAt,
        validity: fwRow.sourceHash === currentHash ? 'current' : 'stale',
        source: 'framework',
      };
    }
  }

  const legacyRow = pickLatestSurface(
    surfaces.filter((s) => s.version !== IELTS_WRITING_FRAMEWORK_VERSION),
    'sample_essay',
  );
  if (legacyRow) {
    const sections = tryNormalizeSampleSections(
      question.task,
      extractPayloadField(legacyRow.payloadJson, 'sections'),
    );
    if (sections) {
      return {
        questionId: question.id,
        sections,
        generatedAt: legacyRow.generatedAt,
        validity: 'legacy',
        source: 'legacy',
      };
    }
  }

  throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });
}
