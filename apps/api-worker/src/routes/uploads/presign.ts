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
import { isLocalDevRequest, signLocalUploadParams } from '../../utils/local-dev';
import { parseJsonBody, requireUserId } from '../user/request-helpers';
import { registerLocalPutRoute } from './local-put';

export function createUploadPresignRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);

  router.post('/uploads/presign', auth, async (c) => {
    const userId = requireUserId(c);
    const rawBody = await parseJsonBody(c);
    const parsed = uploadPresignRequestSchema.parse(rawBody);
    const now = deps?.now ? deps.now() : new Date();
    let objectKey: string;

    try {
      objectKey = buildGradingUploadKey(userId, parsed.contentType, parsed.filename);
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
        if (isLocalDevRequest(c.env, c.req.url) && c.env.R2_BUCKET) {
          const expiresEpochMs = now.getTime() + DEFAULT_PRESIGN_EXPIRES_SECONDS * 1000;
          const sig = await signLocalUploadParams(
            {
              objectKey: objectKey!,
              contentType: parsed.contentType,
              sizeBytes: parsed.sizeBytes,
              expiresEpochMs,
            },
            c.env,
          );
          const localUrl = new URL('/uploads/local-put', new URL(c.req.url).origin);
          localUrl.searchParams.set('key', objectKey!);
          localUrl.searchParams.set('contentType', parsed.contentType);
          localUrl.searchParams.set('sizeBytes', String(parsed.sizeBytes));
          localUrl.searchParams.set('expires', String(expiresEpochMs));
          localUrl.searchParams.set('sig', sig);
          return c.json(
            uploadPresignResponseSchema.parse({
              uploadUrl: localUrl.toString(),
              objectKey: objectKey!,
              expiresAt: new Date(expiresEpochMs).toISOString(),
            }),
            200,
          );
        }
        throw new HTTPException(503, { message: 'Direct upload presign is not configured' });
      }
      if (err instanceof R2PresignKeyError) {
        throw new HTTPException(400, { message: err.message });
      }
      throw err;
    }
  });

  registerLocalPutRoute(router, deps);

  return router;
}
