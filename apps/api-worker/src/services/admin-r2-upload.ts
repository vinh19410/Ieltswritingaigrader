import { HTTPException } from 'hono/http-exception';
import type { AdminQuestionUploadImageResponse } from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';

export const ADMIN_UPLOAD_IMAGE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const R2_KEY_PREFIX = 'writing-questions';
const SAFE_QUESTION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

type AllowedImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function detectMagicImageMime(bytes: Uint8Array): AllowedImageMime | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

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
  if (params.file.size > ADMIN_UPLOAD_IMAGE_MAX_BYTES) {
    throw new HTTPException(413, { message: 'File phải nhỏ hơn 10MB' });
  }
  if (params.file.size === 0) {
    throw new HTTPException(400, { message: 'File rỗng' });
  }

  const declaredMime = params.file.type?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (declaredMime && !(declaredMime in MIME_TO_EXT)) {
    throw new HTTPException(400, { message: 'Định dạng file không hỗ trợ' });
  }

  const bytes = new Uint8Array(await params.file.arrayBuffer());
  if (bytes.byteLength > ADMIN_UPLOAD_IMAGE_MAX_BYTES) {
    throw new HTTPException(413, { message: 'File phải nhỏ hơn 10MB' });
  }

  const detectedMime = detectMagicImageMime(bytes);
  if (!detectedMime) {
    throw new HTTPException(400, { message: 'Định dạng file không hỗ trợ' });
  }
  if (declaredMime && declaredMime !== detectedMime) {
    throw new HTTPException(400, { message: 'MIME type không khớp nội dung ảnh thực tế' });
  }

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
    ext: MIME_TO_EXT[detectedMime],
  });

  await env.R2_BUCKET.put(key, bytes, {
    httpMetadata: { contentType: detectedMime },
  });

  return { imageUrl: `${r2PublicUrlPrefix}/${key}` };
}
