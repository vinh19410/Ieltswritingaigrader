import { HTTPException } from 'hono/http-exception';
import type { AdminQuestionUploadImageResponse } from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';
import { IMAGE_UPLOAD_MAX_BYTES, validateImageFile } from './image-upload-validation';

export const ADMIN_UPLOAD_IMAGE_MAX_BYTES = IMAGE_UPLOAD_MAX_BYTES;
const R2_KEY_PREFIX = 'writing-questions';
const SAFE_QUESTION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export function isReusableWritingQuestionsKey(key: string): boolean {
  if (!key || !key.startsWith(`${R2_KEY_PREFIX}/`)) return false;
  if (key.includes('?') || key.includes('#') || key.includes('..') || key.includes('\\')) {
    return false;
  }
  if (/[\x00-\x1f\x7f]/u.test(key)) return false;
  return key.length > R2_KEY_PREFIX.length + 1;
}

/**
 * Every image an admin uploads or cleans gets its own key. Browsers, the CDN and the AI provider
 * cache images by address, so overwriting an object would keep serving the replaced image.
 * Crawls recognise these images by the `manual/` folder and leave them in place.
 */
export function createQuestionImageKey(questionId: string | undefined, ext: string): string {
  if (questionId && !SAFE_QUESTION_ID_RE.test(questionId)) {
    throw new HTTPException(400, { message: 'questionId không hợp lệ' });
  }
  return `${R2_KEY_PREFIX}/manual/${questionId || 'tmp'}-${crypto.randomUUID()}.${ext}`;
}

export async function uploadAdminQuestionImageToR2(
  env: Pick<WorkerEnv, 'R2_BUCKET' | 'R2_PUBLIC_URL'>,
  params: {
    file: File;
    questionId?: string;
  },
): Promise<AdminQuestionUploadImageResponse> {
  const image = await validateImageFile(params.file);

  if (!env.R2_BUCKET) {
    throw new HTTPException(503, { message: 'R2_BUCKET binding is not configured' });
  }
  const r2PublicUrlPrefix = (env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  if (!r2PublicUrlPrefix) {
    throw new HTTPException(503, { message: 'R2_PUBLIC_URL is not configured' });
  }

  const key = createQuestionImageKey(params.questionId, image.ext);

  await env.R2_BUCKET.put(key, image.bytes, {
    httpMetadata: { contentType: image.mime },
  });

  return { imageUrl: `${r2PublicUrlPrefix}/${key}` };
}
