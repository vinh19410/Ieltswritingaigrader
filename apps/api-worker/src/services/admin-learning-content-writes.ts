import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import {
  GUIDE_SCHEMA_VERSION,
  type AdminCollocationsPatch,
  type AdminCollocationsSurfaceResponse,
  type AdminWritingGuidePatch,
  type AdminWritingGuideSurfaceResponse,
} from '@writebuddy/contracts';
import { toUtcIso24, writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  parseGeneratedWritingGuide,
  validateGeneratedWritingGuide,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import {
  computeAdminSampleEssayCascade,
  extractPayloadField,
  pickLatestSurface,
  resolveAdminSurfaceValidity,
} from './admin-learning-content-helpers';
import {
  LEARNING_SURFACE_NOT_FOUND,
  loadQuestionAndSurfaces,
  SurfaceValidationError,
} from './admin-learning-content-service';
import {
  COLLOCATION_PROMPT_VERSION,
  parseCollocationGroups,
  toCurrentCollocationGroups,
} from './collocation-surface';
import { upsertSurfaceRow, type SurfaceRow, type SurfaceType } from './learning-content-ai';

export { updateAdminSampleEssay } from './admin-sample-essay-write';

async function persistSurfaceAndTouch(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  row: SurfaceRow & { surfaceType: SurfaceType },
  nowIso: string,
): Promise<void> {
  await upsertSurfaceRow(env, row, null, true);
  await db
    .update(writingQuestions)
    .set({ updatedAt: nowIso })
    .where(eq(writingQuestions.id, row.questionId));
}

export async function updateAdminWritingGuide(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  id: string,
  body: AdminWritingGuidePatch,
  now: Date = new Date(),
): Promise<AdminWritingGuideSurfaceResponse> {
  const { question, surfaces } = await loadQuestionAndSurfaces(db, id);
  const existing = pickLatestSurface(surfaces, 'writing_guide', GUIDE_SCHEMA_VERSION);
  if (!existing) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  const validated = validateGeneratedWritingGuide(
    question.task,
    JSON.stringify({ sections: body.sections }),
  );
  if (!validated.ok) throw new SurfaceValidationError(validated.issues);

  const stored = parseGeneratedWritingGuide(
    question.task,
    JSON.stringify({ sections: extractPayloadField(existing.payloadJson, 'sections') }),
  );
  if (
    stored.ok &&
    JSON.stringify(validated.sections) === JSON.stringify(stored.sections) &&
    existing.version === GUIDE_SCHEMA_VERSION
  ) {
    return {
      questionId: question.id,
      sections: validated.sections,
      generatedAt: existing.generatedAt,
      version: existing.version,
      validity: resolveAdminSurfaceValidity(question, true, existing.sourceHash),
      cascade: computeAdminSampleEssayCascade(question, surfaces),
    };
  }

  const nowIso = toUtcIso24(now);
  const nextRow = {
    questionId: question.id,
    surfaceType: 'writing_guide' as const,
    version: GUIDE_SCHEMA_VERSION,
    sourceHash: existing.sourceHash,
    generatedAt: nowIso,
    payloadJson: JSON.stringify({ sections: validated.sections }),
  };
  await persistSurfaceAndTouch(db, env, nextRow, nowIso);
  const nextSurfaces = [
    ...surfaces.filter((s) => !(s.surfaceType === 'writing_guide' && s.version === GUIDE_SCHEMA_VERSION)),
    nextRow,
  ];
  return {
    questionId: question.id,
    sections: validated.sections,
    generatedAt: nowIso,
    version: GUIDE_SCHEMA_VERSION,
    validity: resolveAdminSurfaceValidity(question, true, nextRow.sourceHash),
    cascade: computeAdminSampleEssayCascade(question, nextSurfaces),
  };
}

export async function updateAdminCollocations(
  db: WriteBuddyD1Db,
  env: WorkerEnv,
  id: string,
  body: AdminCollocationsPatch,
  now: Date = new Date(),
): Promise<AdminCollocationsSurfaceResponse> {
  const { question, surfaces } = await loadQuestionAndSurfaces(db, id);
  const existing = pickLatestSurface(surfaces, 'collocations', COLLOCATION_PROMPT_VERSION);
  if (!existing) throw new HTTPException(404, { message: LEARNING_SURFACE_NOT_FOUND });

  let groups;
  try {
    groups = parseCollocationGroups(body.groups);
  } catch (err) {
    throw new SurfaceValidationError([err instanceof Error ? err.message : 'invalid_groups']);
  }

  const stored = toCurrentCollocationGroups(extractPayloadField(existing.payloadJson, 'groups'));
  if (
    stored !== null &&
    JSON.stringify(groups) === JSON.stringify(stored) &&
    existing.version === COLLOCATION_PROMPT_VERSION
  ) {
    return {
      questionId: question.id,
      groups,
      generatedAt: existing.generatedAt,
      validity: resolveAdminSurfaceValidity(question, true, existing.sourceHash),
      cascade: computeAdminSampleEssayCascade(question, surfaces),
    };
  }

  const nowIso = toUtcIso24(now);
  const nextRow = {
    questionId: question.id,
    surfaceType: 'collocations' as const,
    version: COLLOCATION_PROMPT_VERSION,
    sourceHash: existing.sourceHash,
    generatedAt: nowIso,
    payloadJson: JSON.stringify({ groups }),
  };
  await persistSurfaceAndTouch(db, env, nextRow, nowIso);
  const nextSurfaces = [
    ...surfaces.filter((s) => !(s.surfaceType === 'collocations' && s.version === COLLOCATION_PROMPT_VERSION)),
    nextRow,
  ];
  return {
    questionId: question.id,
    groups,
    generatedAt: nowIso,
    validity: resolveAdminSurfaceValidity(question, true, nextRow.sourceHash),
    cascade: computeAdminSampleEssayCascade(question, nextSurfaces),
  };
}
