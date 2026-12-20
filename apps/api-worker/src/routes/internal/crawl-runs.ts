import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { internalCrawlRunCreateSchema } from '@writebuddy/contracts';
import { crawlRuns, toUtcIso24 } from '@writebuddy/db-d1';
import { generateObjectIdHex } from '../../services/admin-writing-questions-helpers';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

const MAX_IDEMPOTENCY_KEY_LENGTH = 128;

function parseUtc24OrThrow(raw: string, fieldName: string): string {
  try {
    return toUtcIso24(raw);
  } catch {
    throw new HTTPException(400, { message: `Invalid timestamp for ${fieldName}` });
  }
}

export function createInternalCrawlRunsRoutes(_deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/crawl-runs', async (c) => {
    const idempotencyKey = c.req.header('Idempotency-Key')?.trim() ?? '';
    if (idempotencyKey.length === 0 || idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
      throw new HTTPException(400, {
        message: 'Idempotency-Key header is required (1..128 characters)',
      });
    }

    const rawBody = await parseJsonBody(c);
    const parsed = internalCrawlRunCreateSchema.parse(rawBody);
    const startedAt = parseUtc24OrThrow(parsed.startedAt, 'startedAt');
    const finishedAt =
      parsed.finishedAt != null ? parseUtc24OrThrow(parsed.finishedAt, 'finishedAt') : null;

    c.set('internalItemCount', 1);
    const db = c.get('db');
    const id = generateObjectIdHex();

    const inserted = await db
      .insert(crawlRuns)
      .values({
        id,
        idempotencyKey,
        status: parsed.status,
        statsJson: JSON.stringify(parsed.stats),
        orphanCandidatesJson:
          parsed.orphanCandidates != null ? JSON.stringify(parsed.orphanCandidates) : null,
        startedAt,
        finishedAt,
      })
      .onConflictDoNothing({ target: crawlRuns.idempotencyKey })
      .returning({
        id: crawlRuns.id,
        idempotencyKey: crawlRuns.idempotencyKey,
        status: crawlRuns.status,
      });

    if (inserted[0]) {
      return c.json(
        {
          id: inserted[0].id,
          idempotencyKey: inserted[0].idempotencyKey,
          status: inserted[0].status,
          deduplicated: false,
        },
        201,
      );
    }

    const existing = await db
      .select({
        id: crawlRuns.id,
        idempotencyKey: crawlRuns.idempotencyKey,
        status: crawlRuns.status,
      })
      .from(crawlRuns)
      .where(eq(crawlRuns.idempotencyKey, idempotencyKey))
      .limit(1);

    const row = existing[0];
    if (!row) {
      throw new HTTPException(500, { message: 'Failed to load deduplicated crawl run' });
    }

    return c.json(
      {
        id: row.id,
        idempotencyKey: row.idempotencyKey,
        status: row.status,
        deduplicated: true,
      },
      200,
    );
  });

  return router;
}
