import type { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  UPLOAD_PRESIGN_ALLOWED_MIME_TYPES,
  UPLOAD_PRESIGN_MAX_BYTES,
} from '@writebuddy/contracts';
import { R2PresignKeyError, validateSafeObjectKey } from '../../extraction/r2-presigner';
import type { AppEnv, WorkerDeps } from '../../types';
import {
  isLocalDevRequest,
  readBoundedStream,
  verifyLocalUploadParams,
} from '../../utils/local-dev';

const ALLOWED_MIME_SET = new Set<string>(UPLOAD_PRESIGN_ALLOWED_MIME_TYPES);
const GRADING_UPLOAD_PREFIX = 'tmp/grading-uploads/';
const STRICT_INT_RE = /^\d+$/;

function parseStrictPositiveInt(raw: string | undefined): number | null {
  if (!raw || !STRICT_INT_RE.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function registerLocalPutRoute(router: Hono<AppEnv>, deps?: WorkerDeps): void {
  router.put('/uploads/local-put', async (c) => {
    if (!isLocalDevRequest(c.env, c.req.url)) {
      throw new HTTPException(404, { message: 'Not Found' });
    }
    if (!c.env.R2_BUCKET) {
      throw new HTTPException(503, { message: 'R2 storage binding is not configured' });
    }

    const key = c.req.query('key');
    const contentType = c.req.query('contentType')?.trim().toLowerCase();
    const sizeBytes = parseStrictPositiveInt(c.req.query('sizeBytes'));
    const expiresEpochMs = parseStrictPositiveInt(c.req.query('expires'));
    const sig = c.req.query('sig');

    if (!key || !contentType || sizeBytes === null || expiresEpochMs === null || !sig) {
      throw new HTTPException(400, { message: 'Missing or invalid local upload query parameters' });
    }

    let safeKey: string;
    try {
      safeKey = validateSafeObjectKey(key);
    } catch (err) {
      const message = err instanceof R2PresignKeyError ? err.message : 'Invalid R2 object key';
      throw new HTTPException(400, { message });
    }
    if (!safeKey.startsWith(GRADING_UPLOAD_PREFIX) || safeKey.length <= GRADING_UPLOAD_PREFIX.length) {
      throw new HTTPException(400, { message: 'Upload key must be under tmp/grading-uploads/' });
    }
    if (!ALLOWED_MIME_SET.has(contentType)) {
      throw new HTTPException(400, { message: 'Unsupported upload content type' });
    }
    if (sizeBytes < 1 || sizeBytes > UPLOAD_PRESIGN_MAX_BYTES) {
      throw new HTTPException(400, { message: 'Upload size out of allowed range' });
    }

    const now = deps?.now ? deps.now() : new Date();
    if (expiresEpochMs < now.getTime()) {
      throw new HTTPException(403, { message: 'Local upload URL has expired' });
    }

    const validSig = await verifyLocalUploadParams(
      { objectKey: safeKey, contentType, sizeBytes, expiresEpochMs },
      sig,
      c.env,
    );
    if (!validSig) {
      throw new HTTPException(403, { message: 'Invalid local upload signature' });
    }

    const headerMime = c.req.header('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
    if (headerMime !== contentType) {
      throw new HTTPException(400, { message: 'Content-Type header does not match signed contentType' });
    }

    const contentLengthHeader = c.req.header('Content-Length');
    if (contentLengthHeader !== undefined) {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > UPLOAD_PRESIGN_MAX_BYTES) {
        throw new HTTPException(413, { message: 'Upload body exceeds maximum allowed size' });
      }
    }

    const bodyStream = c.req.raw.body;
    if (!bodyStream) {
      throw new HTTPException(400, { message: 'Upload body is required' });
    }
    const bytes = await readBoundedStream(bodyStream, UPLOAD_PRESIGN_MAX_BYTES);
    if (bytes === 'too_large') {
      throw new HTTPException(413, { message: 'Upload body exceeds maximum allowed size' });
    }
    if (bytes.byteLength !== sizeBytes) {
      throw new HTTPException(400, { message: 'Upload body size does not match signed sizeBytes' });
    }

    await c.env.R2_BUCKET.put(safeKey, bytes, { httpMetadata: { contentType } });
    return c.json({ ok: true, objectKey: safeKey, sizeBytes: bytes.byteLength }, 200);
  });
}
