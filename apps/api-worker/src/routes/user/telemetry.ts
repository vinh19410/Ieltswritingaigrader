import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { telemetryWaitEvents, toUtcIso24 } from '@writebuddy/db-d1';
import { WAIT_EVENT_MAX_BODY_BYTES, waitEventSchema } from '@writebuddy/domain/shared';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import type { AppEnv, WorkerDeps } from '../../types';
import { requireUserId } from './request-helpers';

const PAYLOAD_TOO_LARGE_MSG = 'Wait event payload must be 2KB or smaller';

function stripClientUserId(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  if (!('userId' in body)) return body;
  const { userId: _ignored, ...rest } = body as Record<string, unknown>;
  return rest;
}

export function createTelemetryRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.post('/telemetry/wait-event', auth, async (c) => {
    const userId = requireUserId(c);

    const contentLengthRaw = c.req.header('content-length');
    if (contentLengthRaw !== undefined) {
      const contentLength = Number(contentLengthRaw);
      if (Number.isFinite(contentLength) && contentLength > WAIT_EVENT_MAX_BODY_BYTES) {
        throw new HTTPException(413, { message: PAYLOAD_TOO_LARGE_MSG });
      }
    }

    const rawBytes = await c.req.arrayBuffer();
    if (rawBytes.byteLength > WAIT_EVENT_MAX_BODY_BYTES) {
      throw new HTTPException(413, { message: PAYLOAD_TOO_LARGE_MSG });
    }

    let decoded: unknown;
    try {
      const text = new TextDecoder().decode(rawBytes);
      decoded = JSON.parse(text);
    } catch {
      throw new HTTPException(400, { message: 'Invalid wait event' });
    }

    const parsed = waitEventSchema.parse(stripClientUserId(decoded));
    const now = deps?.now ? deps.now() : new Date();

    try {
      await c.get('db').insert(telemetryWaitEvents).values({
        id: crypto.randomUUID(),
        userId,
        kind: parsed.kind,
        payloadJson: JSON.stringify(parsed),
        createdAt: toUtcIso24(now),
      });
    } catch (err) {
      console.warn(
        '[telemetry] Failed to insert wait event:',
        err instanceof Error ? err.message : String(err),
      );
    }

    return c.body(null, 204);
  });

  return router;
}
