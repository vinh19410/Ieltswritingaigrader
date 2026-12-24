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

function resolveUploadKey(input: {
  r2PublicUrlPrefix: string;
  existingImageUrl?: string;
  questionId?: string;
  ext: string;
}): string {
  const existing = input.existingImageUrl?.trim() ?? '';
  if (input.r2PublicUrlPrefix.length > 0 && existing.startsWith(`${input.r2PublicUrlPrefix}/`)) {
    const candidateKey = existing.slice(input.r2PublicUrlPrefix.length + 1);
    if (isReusableWritingQuestionsKey(candidateKey)) {
      return candidateKey;
    }
  }

  if (input.questionId !== undefined && input.questionId !== '') {
    if (!SAFE_QUESTION_ID_RE.test(input.questionId)) {
      throw new HTTPException(400, { message: 'questionId không hợp lệ' });
    }
    return `${R2_KEY_PREFIX}/manual/${input.questionId}.${input.ext}`;
  }

  return `${R2_KEY_PREFIX}/manual/tmp-${crypto.randomUUID()}.${input.ext}`;
}

export async function uploadAdminQuestionImageToR2(
  env: Pick<WorkerEnv, 'R2_BUCKET' | 'R2_PUBLIC_URL'>,
  params: {
    file: File;
    existingImageUrl?: string;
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

  const key = resolveUploadKey({
    r2PublicUrlPrefix,
    existingImageUrl: params.existingImageUrl,
    questionId: params.questionId,
    ext: image.ext,
  });

  await env.R2_BUCKET.put(key, image.bytes, {
    httpMetadata: { contentType: image.mime },
  });

  return { imageUrl: `${r2PublicUrlPrefix}/${key}` };
}
