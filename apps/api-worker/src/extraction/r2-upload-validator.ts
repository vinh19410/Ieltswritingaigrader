import { HTTPException } from 'hono/http-exception';
import { UPLOAD_PRESIGN_MAX_BYTES, type UploadPresignContentType } from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';
import {
  DocxExtractionError,
  DocxSizeLimitError,
  extractDocxFromStream,
} from './docx-stream-extractor';
import {
  buildGradingUploadPrefix,
  R2PresignKeyError,
  validateSafeObjectKey,
} from './r2-presigner';

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface ExtractFromR2Input {
  userId: string;
  r2UploadKey: string;
  filename: string;
  contentType: UploadPresignContentType;
}

/**
 * Enforces safe key syntax and strict per-user ownership prefix
 * (`tmp/grading-uploads/${safeUserId}/`) to prevent cross-user IDOR.
 */
export function assertOwnedUploadKey(r2UploadKey: string, userId: string): string {
  let validKey: string;
  let expectedPrefix: string;
  try {
    validKey = validateSafeObjectKey(r2UploadKey);
    expectedPrefix = buildGradingUploadPrefix(userId);
  } catch (err) {
    const message = err instanceof R2PresignKeyError ? err.message : 'Invalid upload key';
    throw new HTTPException(400, { message });
  }
  if (!validKey.startsWith(expectedPrefix) || validKey.length <= expectedPrefix.length) {
    throw new HTTPException(403, { message: 'Upload key does not belong to current user' });
  }
  return validKey;
}

export function assertMatchingContentType(
  storedContentType: string | undefined,
  expected: UploadPresignContentType,
): void {
  const normalized = storedContentType?.split(';')[0]?.trim().toLowerCase();
  if (normalized && normalized !== expected) {
    throw new HTTPException(400, { message: 'Uploaded file content type does not match request' });
  }
}

export async function cancelR2Body(body: ReadableStream<Uint8Array> | null): Promise<void> {
  if (!body) return;
  try {
    await body.cancel();
  } catch {
    // Ignore already-closed stream errors.
  }
}

export async function headValidatedR2Upload(
  input: ExtractFromR2Input,
  env: Pick<WorkerEnv, 'R2_BUCKET'>,
): Promise<{ safeKey: string; size: number }> {
  const safeKey = assertOwnedUploadKey(input.r2UploadKey, input.userId);
  if (!env.R2_BUCKET) {
    throw new HTTPException(503, { message: 'R2 storage binding is not configured' });
  }

  const head = await env.R2_BUCKET.head(safeKey);
  if (!head) throw new HTTPException(404, { message: 'Uploaded file not found' });
  if (head.size > UPLOAD_PRESIGN_MAX_BYTES) {
    throw new HTTPException(413, { message: 'File must be under 10 MB' });
  }
  assertMatchingContentType(head.httpMetadata?.contentType, input.contentType);
  return { safeKey, size: head.size };
}

export async function getValidatedR2Upload(
  input: ExtractFromR2Input,
  env: Pick<WorkerEnv, 'R2_BUCKET'>,
): Promise<{ safeKey: string; obj: R2ObjectBody }> {
  const safeKey = assertOwnedUploadKey(input.r2UploadKey, input.userId);
  if (!env.R2_BUCKET) {
    throw new HTTPException(503, { message: 'R2 storage binding is not configured' });
  }

  const obj = await env.R2_BUCKET.get(safeKey);
  if (!obj) throw new HTTPException(404, { message: 'Uploaded file not found' });
  if (obj.size > UPLOAD_PRESIGN_MAX_BYTES) {
    await cancelR2Body(obj.body);
    throw new HTTPException(413, { message: 'File must be under 10 MB' });
  }
  try {
    assertMatchingContentType(obj.httpMetadata?.contentType, input.contentType);
  } catch (err) {
    await cancelR2Body(obj.body);
    throw err;
  }
  return { safeKey, obj };
}

/**
 * Step 1 (`load-input`): validates ownership, R2 head metadata (`404`, `413`, MIME match).
 * Extracts DOCX locally via `fflate` (0 OpenAI calls); defers PDF & images to Step 2.
 */
export async function prepareR2UploadForGrading(
  input: ExtractFromR2Input,
  env: Pick<WorkerEnv, 'R2_BUCKET'>,
): Promise<{ safeKey: string; extractedText?: string }> {
  const { safeKey } = await headValidatedR2Upload(input, env);
  if (input.contentType !== DOCX_MIME) {
    return { safeKey };
  }

  const { obj } = await getValidatedR2Upload(input, env);
  try {
    return { safeKey, extractedText: await extractDocxFromStream(obj.body) };
  } catch (err) {
    if (err instanceof DocxSizeLimitError) throw new HTTPException(413, { message: err.message });
    if (err instanceof DocxExtractionError) throw new HTTPException(422, { message: err.message });
    throw err;
  }
}
