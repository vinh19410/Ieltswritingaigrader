import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  INTERNAL_UPLOAD_PRESIGN_MAX_BYTES,
  internalUploadPresignRequestSchema,
} from '@writebuddy/contracts';
import {
  createR2PresignedPutUrl,
  DEFAULT_PRESIGN_EXPIRES_SECONDS,
  R2PresignConfigError,
  R2PresignKeyError,
  validateSafeObjectKey,
} from '../../extraction/r2-presigner';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

const ALLOWED_KEY_PREFIX = 'writing-questions/';
const SAFE_KEY_SEGMENT_RE = /^[A-Za-z0-9._-]{1,128}$/;

function assertSafeInternalUploadKey(objectKey: string): string {
  if (
    !objectKey.startsWith(ALLOWED_KEY_PREFIX) ||
    objectKey.length <= ALLOWED_KEY_PREFIX.length ||
    objectKey.endsWith('/') ||
    objectKey.includes('%') ||
    objectKey.includes('\\') ||
    objectKey.includes('\0')
  ) {
    throw new HTTPException(400, {
      message: 'objectKey must be a safe path under writing-questions/',
    });
  }

  const segments = objectKey.slice(ALLOWED_KEY_PREFIX.length).split('/');
  for (const segment of segments) {
    if (
      !SAFE_KEY_SEGMENT_RE.test(segment) ||
      segment === '.' ||
      segment === '..' ||
      segment.includes('..')
    ) {
      throw new HTTPException(400, {
        message: 'Invalid path segment in objectKey',
      });
    }
  }

  return validateSafeObjectKey(objectKey);
}

export function createInternalUploadsPresignRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/uploads/presign', async (c) => {
    const rawBody = await parseJsonBody(c);
    const parsed = internalUploadPresignRequestSchema.parse(rawBody);
    c.set('internalItemCount', 1);

    const now = deps?.now ? deps.now() : new Date();
    try {
      const safeKey = assertSafeInternalUploadKey(parsed.objectKey);
      const presigned = await createR2PresignedPutUrl(
        {
          objectKey: safeKey,
          contentType: parsed.contentType,
          sizeBytes: parsed.sizeBytes,
          ...(parsed.cacheControl ? { cacheControl: parsed.cacheControl } : {}),
          maxBytes: INTERNAL_UPLOAD_PRESIGN_MAX_BYTES,
          expiresSeconds: DEFAULT_PRESIGN_EXPIRES_SECONDS,
          now,
        },
        c.env,
      );

      const publicBase = c.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '') ?? '';
      const publicUrl = publicBase.length > 0 ? `${publicBase}/${presigned.objectKey}` : undefined;

      return c.json(
        {
          uploadUrl: presigned.uploadUrl,
          objectKey: presigned.objectKey,
          expiresAt: presigned.expiresAt,
          ...(publicUrl ? { publicUrl } : {}),
        },
        200,
      );
    } catch (err) {
      if (err instanceof R2PresignConfigError) {
        throw new HTTPException(503, { message: 'R2 presign credentials are not configured' });
      }
      if (err instanceof R2PresignKeyError) {
        throw new HTTPException(400, { message: err.message });
      }
      throw err;
    }
  });

  return router;
}
