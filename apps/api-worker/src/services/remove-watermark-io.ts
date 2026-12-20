import { HTTPException } from 'hono/http-exception';
import { validateConfiguredMultimodalSource } from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { FetchFn } from '../types';
import { extractLocalMediaR2Key, readBoundedStream } from '../utils/local-dev';

export const REMOVE_WATERMARK_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
export const REMOVE_WATERMARK_MAX_REDIRECTS = 3;
export const B64_DECODE_CHUNK_CHARS = 65_536; // 64 KB (multiple of 4)
const DOWNLOAD_TIMEOUT_MS = 30_000;

export type OpenAiOnlyEnv = Omit<WorkerEnv, 'DB'>;

const B64_LUT = (() => {
  const lut = new Uint8Array(128).fill(255);
  for (let i = 0; i < 26; i += 1) lut[65 + i] = i;
  for (let i = 0; i < 26; i += 1) lut[97 + i] = 26 + i;
  for (let i = 0; i < 10; i += 1) lut[48 + i] = 52 + i;
  lut[43] = 62;
  lut[47] = 63;
  return lut;
})();

/**
 * Decodes `b64_json` in 64 KB base64-char chunks directly into a single
 * pre-allocated `Uint8Array` (zero intermediate strings or Buffer copies).
 */
export function decodeBase64Chunked64KB(b64: string): Uint8Array {
  const clean = /\s/.test(b64) ? b64.replace(/\s+/g, '') : b64;
  if (clean.length === 0 || clean.length % 4 !== 0) {
    throw new Error('Invalid base64 image payload');
  }
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const outputLength = (clean.length / 4) * 3 - padding;
  const out = new Uint8Array(outputLength);
  let outPos = 0;

  for (let chunkStart = 0; chunkStart < clean.length; chunkStart += B64_DECODE_CHUNK_CHARS) {
    const chunkEnd = Math.min(chunkStart + B64_DECODE_CHUNK_CHARS, clean.length);
    for (let i = chunkStart; i < chunkEnd; i += 4) {
      const c0 = clean.charCodeAt(i);
      const c1 = clean.charCodeAt(i + 1);
      const c2 = clean.charCodeAt(i + 2);
      const c3 = clean.charCodeAt(i + 3);
      const v0 = c0 < 128 ? B64_LUT[c0] : 255;
      const v1 = c1 < 128 ? B64_LUT[c1] : 255;
      if (v0 === 255 || v1 === 255) throw new Error('Invalid base64 character');

      const isLast = i + 4 === clean.length;
      if (isLast && c2 === 61 && c3 === 61) {
        out[outPos++] = (v0 << 2) | (v1 >> 4);
      } else if (isLast && c3 === 61) {
        const v2 = c2 < 128 ? B64_LUT[c2] : 255;
        if (v2 === 255) throw new Error('Invalid base64 character');
        out[outPos++] = (v0 << 2) | (v1 >> 4);
        out[outPos++] = ((v1 & 0x0f) << 4) | (v2 >> 2);
      } else {
        const v2 = c2 < 128 ? B64_LUT[c2] : 255;
        const v3 = c3 < 128 ? B64_LUT[c3] : 255;
        if (v2 === 255 || v3 === 255) throw new Error('Invalid base64 character');
        out[outPos++] = (v0 << 2) | (v1 >> 4);
        out[outPos++] = ((v1 & 0x0f) << 4) | (v2 >> 2);
        out[outPos++] = ((v2 & 0x03) << 6) | v3;
      }
    }
  }
  return out;
}

export function detectSourceImageMime(bytes: Uint8Array): { mime: string; name: string } {
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', name: 'source.jpg' };
  }
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', name: 'source.webp' };
  }
  return { mime: 'image/png', name: 'source.png' };
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function cancelSafely(body: ReadableStream<Uint8Array> | null): Promise<void> {
  if (!body) return;
  try {
    await body.cancel();
  } catch {
    // Stream already closed.
  }
}

function buildWatermarkSourcePolicy(
  env: Pick<WorkerEnv, 'SAMPLE_ESSAY_IMAGE_HOSTS' | 'R2_PUBLIC_URL'>,
) {
  return {
    configuredHosts: env.SAMPLE_ESSAY_IMAGE_HOSTS,
    defaultHosts: ['cms.youpass.vn'],
    r2PublicUrl: env.R2_PUBLIC_URL,
  };
}

export function validateWatermarkSourceUrl(
  sourceUrl: string,
  env: Pick<WorkerEnv, 'SAMPLE_ESSAY_IMAGE_HOSTS' | 'R2_PUBLIC_URL' | 'LOCAL_DEV_MODE'>,
): string {
  if (extractLocalMediaR2Key(sourceUrl, env)) {
    return new URL(sourceUrl).toString();
  }
  const checked = validateConfiguredMultimodalSource(sourceUrl, buildWatermarkSourcePolicy(env));
  if (!checked.ok) {
    throw new HTTPException(400, { message: `URL ảnh không hợp lệ: ${checked.reason}` });
  }
  return checked.url;
}

export async function downloadBoundedSourceImage(
  sourceUrl: string,
  env: OpenAiOnlyEnv,
  fetchImpl: FetchFn = fetch,
): Promise<Uint8Array<ArrayBuffer>> {
  const localKey = extractLocalMediaR2Key(sourceUrl, env);
  if (localKey) {
    if (!env.R2_BUCKET) {
      throw new HTTPException(503, { message: 'R2 storage binding is not configured' });
    }
    const obj = await env.R2_BUCKET.get(localKey);
    if (!obj) {
      throw new HTTPException(502, { message: 'Tải ảnh gốc thất bại (không tìm thấy trên R2 local)' });
    }
    if (obj.size > REMOVE_WATERMARK_MAX_BYTES) {
      await cancelSafely(obj.body);
      throw new HTTPException(413, { message: 'Ảnh gốc vượt quá giới hạn 8 MB' });
    }
    const bytes = await readBoundedStream(obj.body, REMOVE_WATERMARK_MAX_BYTES);
    if (bytes === 'too_large') throw new HTTPException(413, { message: 'Ảnh gốc vượt quá giới hạn 8 MB' });
    if (bytes.byteLength === 0) throw new HTTPException(400, { message: 'Ảnh gốc rỗng' });
    return bytes;
  }

  const policy = buildWatermarkSourcePolicy(env);
  let currentUrl = validateWatermarkSourceUrl(sourceUrl, env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    for (let redirects = 0; redirects <= REMOVE_WATERMARK_MAX_REDIRECTS; redirects += 1) {
      const response = await fetchImpl(currentUrl, { redirect: 'manual', signal: controller.signal });
      if (isRedirect(response.status)) {
        const location = response.headers.get('location');
        await cancelSafely(response.body);
        if (!location || redirects === REMOVE_WATERMARK_MAX_REDIRECTS) {
          throw new HTTPException(400, { message: 'Quá số lần chuyển hướng URL ảnh' });
        }
        let nextUrl: string;
        try {
          nextUrl = new URL(location, currentUrl).toString();
        } catch {
          throw new HTTPException(400, { message: 'Redirect URL không hợp lệ' });
        }
        const checked = validateConfiguredMultimodalSource(nextUrl, policy);
        if (!checked.ok) {
          throw new HTTPException(400, { message: `Redirect URL bị từ chối: ${checked.reason}` });
        }
        currentUrl = checked.url;
        continue;
      }

      if (!response.ok || !response.body) {
        await cancelSafely(response.body);
        throw new HTTPException(502, { message: `Tải ảnh gốc thất bại (HTTP ${response.status})` });
      }

      const contentLength = Number(response.headers.get('content-length'));
      if (Number.isFinite(contentLength) && contentLength > REMOVE_WATERMARK_MAX_BYTES) {
        await cancelSafely(response.body);
        throw new HTTPException(413, { message: 'Ảnh gốc vượt quá giới hạn 8 MB' });
      }

      const merged = await readBoundedStream(response.body, REMOVE_WATERMARK_MAX_BYTES);
      if (merged === 'too_large') {
        throw new HTTPException(413, { message: 'Ảnh gốc vượt quá giới hạn 8 MB' });
      }
      if (merged.byteLength === 0) throw new HTTPException(400, { message: 'Ảnh gốc rỗng' });
      return merged;
    }
    throw new HTTPException(400, { message: 'Quá số lần chuyển hướng URL ảnh' });
  } finally {
    clearTimeout(timer);
  }
}
