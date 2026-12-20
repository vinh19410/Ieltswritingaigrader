import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  UPLOAD_PRESIGN_MAX_BYTES,
  uploadPresignRequestSchema,
  uploadPresignResponseSchema,
} from '@writebuddy/contracts';
import {
  buildGradingUploadKey,
  createR2PresignedPutUrl,
  DEFAULT_PRESIGN_EXPIRES_SECONDS,
  R2PresignConfigError,
  R2PresignKeyError,
} from '../../extraction/r2-presigner';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from '../user/request-helpers';

export function createUploadPresignRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.post('/uploads/presign', auth, async (c) => {
    const userId = requireUserId(c);
    const rawBody = await parseJsonBody(c);
    const parsed = uploadPresignRequestSchema.parse(rawBody);
    const now = deps?.now ? deps.now() : new Date();

    try {
      const objectKey = buildGradingUploadKey(userId, parsed.contentType, parsed.filename);
      const presigned = await createR2PresignedPutUrl(
        {
          objectKey,
          contentType: parsed.contentType,
          sizeBytes: parsed.sizeBytes,
          maxBytes: UPLOAD_PRESIGN_MAX_BYTES,
          expiresSeconds: DEFAULT_PRESIGN_EXPIRES_SECONDS,
          now,
        },
        c.env,
      );

      return c.json(uploadPresignResponseSchema.parse(presigned), 200);
    } catch (err) {
      if (err instanceof R2PresignConfigError) {
        throw new HTTPException(503, { message: 'Direct upload presign is not configured' });
      }
      if (err instanceof R2PresignKeyError) {
        throw new HTTPException(400, { message: err.message });
      }
      throw err;
    }
  });

  return router;
}
