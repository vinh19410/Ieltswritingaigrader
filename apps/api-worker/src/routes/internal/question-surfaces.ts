import { and, eq, type SQL } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { internalQuestionSurfaceActionSchema } from '@writebuddy/contracts';
import { toUtcIso24, writingQuestions, writingQuestionSurfaces } from '@writebuddy/db-d1';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

function parseGeneratedAtOrThrow(raw: string, fieldName = 'generatedAt'): string {
  try {
    return toUtcIso24(raw);
  } catch {
    throw new HTTPException(400, { message: `Invalid timestamp for ${fieldName}` });
  }
}

export function createInternalQuestionSurfacesRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/writing-questions/:id/surfaces', async (c) => {
    const questionId = c.req.param('id')?.trim() ?? '';
    const db = c.get('db');
    const existing = await db
      .select({ id: writingQuestions.id })
      .from(writingQuestions)
      .where(eq(writingQuestions.id, questionId))
      .limit(1);

    if (!existing[0]) {
      throw new HTTPException(404, { message: 'Writing question not found' });
    }

    const rawBody = await parseJsonBody(c);
    const parsed = internalQuestionSurfaceActionSchema.parse(rawBody);
    c.set('internalItemCount', 1);
    const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());

    if (parsed.action === 'upsert') {
      const generatedAt = parseGeneratedAtOrThrow(parsed.generatedAt, 'generatedAt');
      const expectedGeneratedAt =
        parsed.expectedGeneratedAt !== undefined
          ? parseGeneratedAtOrThrow(parsed.expectedGeneratedAt, 'expectedGeneratedAt')
          : undefined;
      const hasExpected =
        parsed.expectedSourceHash !== undefined || expectedGeneratedAt !== undefined;

      if (hasExpected) {
        const conditions: SQL[] = [
          eq(writingQuestionSurfaces.questionId, questionId),
          eq(writingQuestionSurfaces.surfaceType, parsed.surfaceType),
          eq(writingQuestionSurfaces.version, parsed.version),
        ];
        if (parsed.expectedSourceHash !== undefined) {
          conditions.push(eq(writingQuestionSurfaces.sourceHash, parsed.expectedSourceHash));
        }
        if (expectedGeneratedAt !== undefined) {
          conditions.push(eq(writingQuestionSurfaces.generatedAt, expectedGeneratedAt));
        }

        const updated = await db
          .update(writingQuestionSurfaces)
          .set({
            sourceHash: parsed.sourceHash,
            generatedAt,
            payloadJson: JSON.stringify(parsed.payload),
          })
          .where(and(...conditions))
          .returning({ questionId: writingQuestionSurfaces.questionId });

        if (updated.length === 0) {
          throw new HTTPException(409, {
            message: 'Surface compare-and-swap precondition failed',
          });
        }
      } else {
        const inserted = await db
          .insert(writingQuestionSurfaces)
          .values({
            questionId,
            surfaceType: parsed.surfaceType,
            version: parsed.version,
            sourceHash: parsed.sourceHash,
            generatedAt,
            payloadJson: JSON.stringify(parsed.payload),
          })
          .onConflictDoNothing({
            target: [
              writingQuestionSurfaces.questionId,
              writingQuestionSurfaces.surfaceType,
              writingQuestionSurfaces.version,
            ],
          })
          .returning({ questionId: writingQuestionSurfaces.questionId });

        if (inserted.length === 0) {
          throw new HTTPException(409, {
            message: 'Surface already exists; specify expectedSourceHash or expectedGeneratedAt',
          });
        }
      }

      await db
        .update(writingQuestions)
        .set({ updatedAt: nowIso })
        .where(eq(writingQuestions.id, questionId));

      return c.json({ applied: true, action: 'upsert' }, 200);
    }

    const baseConditions: SQL[] = [
      eq(writingQuestionSurfaces.questionId, questionId),
      eq(writingQuestionSurfaces.surfaceType, parsed.surfaceType),
    ];
    if (parsed.version !== undefined) {
      baseConditions.push(eq(writingQuestionSurfaces.version, parsed.version));
    }

    const expectedGeneratedAt =
      parsed.expectedGeneratedAt !== undefined
        ? parseGeneratedAtOrThrow(parsed.expectedGeneratedAt, 'expectedGeneratedAt')
        : undefined;
    const deleteConditions: SQL[] = [...baseConditions];
    const hasExpected =
      parsed.expectedSourceHash !== undefined || expectedGeneratedAt !== undefined;
    if (parsed.expectedSourceHash !== undefined) {
      deleteConditions.push(eq(writingQuestionSurfaces.sourceHash, parsed.expectedSourceHash));
    }
    if (expectedGeneratedAt !== undefined) {
      deleteConditions.push(eq(writingQuestionSurfaces.generatedAt, expectedGeneratedAt));
    }

    const deletedRows = await db
      .delete(writingQuestionSurfaces)
      .where(and(...deleteConditions))
      .returning({ questionId: writingQuestionSurfaces.questionId });

    if (deletedRows.length === 0 && hasExpected) {
      const stillPresent = await db
        .select({ questionId: writingQuestionSurfaces.questionId })
        .from(writingQuestionSurfaces)
        .where(and(...baseConditions))
        .limit(1);
      if (stillPresent.length > 0) {
        throw new HTTPException(409, { message: 'Surface delete precondition failed' });
      }
    }

    if (deletedRows.length > 0) {
      await db
        .update(writingQuestions)
        .set({ updatedAt: nowIso })
        .where(eq(writingQuestions.id, questionId));
    }

    return c.json({ deleted: deletedRows.length, action: 'delete' }, 200);
  });

  return router;
}
