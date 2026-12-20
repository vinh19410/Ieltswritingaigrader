import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  vocabularyLookupRequestSchema,
  vocabularyLookupResponseSchema,
  vocabularyResultSchema,
} from '@writebuddy/contracts';
import { vocabularyCache } from '@writebuddy/db-d1';
import type { AppEnv } from '../../types';

export function createVocabularyRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/vocabulary/lookup', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      throw new HTTPException(400, { message: 'Invalid JSON request body' });
    }

    const { word, direction } = vocabularyLookupRequestSchema.parse(body);

    const rows = await c
      .get('db')
      .select()
      .from(vocabularyCache)
      .where(and(eq(vocabularyCache.word, word), eq(vocabularyCache.direction, direction)))
      .limit(1);

    const cached = rows[0];
    if (!cached) {
      throw new HTTPException(404, { message: 'Từ này chưa có trong từ điển' });
    }

    let rawPayload: unknown;
    try {
      rawPayload = JSON.parse(cached.payloadJson);
    } catch {
      throw new HTTPException(500, { message: 'Cached vocabulary entry is invalid' });
    }

    const parsedResult = vocabularyResultSchema.safeParse(rawPayload);
    if (!parsedResult.success) {
      throw new HTTPException(500, { message: 'Cached vocabulary entry is invalid' });
    }

    return c.json(
      vocabularyLookupResponseSchema.parse({
        cached: true,
        result: parsedResult.data,
      }),
      200,
    );
  });

  return router;
}
