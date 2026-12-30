import { HTTPException } from 'hono/http-exception';
import type { WorkerDeps } from '../types';
import { IMMUTABLE_IMAGE_CACHE_CONTROL } from './image-upload-validation';
import {
  decodeBase64Chunked64KB,
  detectSourceImageMime,
  downloadBoundedSourceImage,
  type OpenAiOnlyEnv,
} from './remove-watermark-io';

export {
  B64_DECODE_CHUNK_CHARS,
  decodeBase64Chunked64KB,
  downloadBoundedSourceImage,
  REMOVE_WATERMARK_MAX_BYTES,
  REMOVE_WATERMARK_MAX_REDIRECTS,
  type OpenAiOnlyEnv,
} from './remove-watermark-io';

export const GPT_IMAGE_2_MODEL = 'gpt-image-2';
export const GPT_IMAGE_2_TIMEOUT_MS = 180_000;

export const WATERMARK_REMOVAL_PROMPT = [
  'Remove only semi-transparent watermark text and logo overlays from this exam chart/table image.',
  'Preserve every chart/table number, axis label, legend, title, grid line, geometry, and color pixel-faithfully.',
  'Reconstruct only the local background under the watermark from neighboring pixels.',
  'Do not invent, estimate, correct, re-typeset, re-layout, crop, or add any text or data.',
].join(' ');

export interface LoadedWatermarkQuestion {
  questionId: string;
  sourceUrl: string;
  r2Key: string;
  previousR2Key?: string;
  shouldSelfHealSource: boolean;
  originalImageUrl: string;
}

export interface EditedWatermarkImageResult {
  imageUrl: string;
  byteLength: number;
}

export interface RemoveWatermarkImageEditInput {
  bytes: Uint8Array;
  mime: string;
  filename: string;
  prompt: string;
  model: string;
}

/**
 * Step 2 (`edit-image`) core:
 * - Receives `openAiOnlyEnv` (NO `DB` binding — 0 D1 calls while talking to OpenAI)
 * - Streams source image <= 8 MB with SSRF + <= 3 redirects validation
 * - Calls GPT Image 2 HTTP API (timeout 180s, 0 retries, 0 magick, 0 Container)
 * - Decodes `b64_json` in 64 KB chunks into 1 `Uint8Array` and writes via `R2_BUCKET.put()`
 */
export async function runRemoveWatermarkEditStep(
  loaded: LoadedWatermarkQuestion,
  openAiOnlyEnv: OpenAiOnlyEnv,
  deps?: WorkerDeps,
): Promise<EditedWatermarkImageResult> {
  if (!openAiOnlyEnv.R2_BUCKET) {
    throw new HTTPException(503, { message: 'R2_BUCKET binding is not configured' });
  }
  const r2PublicUrlPrefix = (openAiOnlyEnv.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  if (!r2PublicUrlPrefix) {
    throw new HTTPException(503, { message: 'R2_PUBLIC_URL is not configured' });
  }

  const fetchImpl = deps?.fetchFn ?? fetch;
  const originalBytes = await downloadBoundedSourceImage(loaded.sourceUrl, openAiOnlyEnv, fetchImpl);
  const { mime, name } = detectSourceImageMime(originalBytes);

  let b64Json: string;
  if (deps?.editWatermarkImage) {
    b64Json = await deps.editWatermarkImage(
      { bytes: originalBytes, mime, filename: name, prompt: WATERMARK_REMOVAL_PROMPT, model: GPT_IMAGE_2_MODEL },
      openAiOnlyEnv,
    );
  } else {
    const apiKey = openAiOnlyEnv.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new HTTPException(503, { message: 'OPENAI_API_KEY is required for watermark removal' });
    }
    const baseUrl = (openAiOnlyEnv.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const form = new FormData();
    form.set('model', GPT_IMAGE_2_MODEL);
    form.set('prompt', WATERMARK_REMOVAL_PROMPT);
    form.set('quality', 'medium');
    form.set('size', 'auto');
    form.set('output_format', 'webp');
    form.set('n', '1');
    form.set('image', new Blob([originalBytes], { type: mime }), name);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GPT_IMAGE_2_TIMEOUT_MS);
    try {
      const res = await fetchImpl(`${baseUrl}/images/edits`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: controller.signal,
      });
      if (!res.ok) {
        let errorCode = 'unknown';
        try {
          const errJson = (await res.json()) as { error?: { code?: unknown; type?: unknown } };
          const rawCode =
            typeof errJson?.error?.code === 'string'
              ? errJson.error.code
              : typeof errJson?.error?.type === 'string'
                ? errJson.error.type
                : '';
          if (/^[a-z0-9_]{1,64}$/i.test(rawCode)) {
            errorCode = rawCode;
          }
        } catch {
          // Non-JSON upstream error body; omit raw text to avoid leaking keys or proxy URLs.
        }
        console.error(
          `[remove-watermark] OpenAI images.edit failed status=${res.status} code=${errorCode}`,
        );
        throw new HTTPException(502, {
          message: `OpenAI images.edit failed (HTTP ${res.status})`,
        });
      }
      const json = (await res.json()) as { data?: Array<{ b64_json?: string | null }> };
      const dataB64 = json.data?.[0]?.b64_json;
      if (!dataB64) {
        throw new HTTPException(502, { message: 'OpenAI images.edit returned no b64_json image data' });
      }
      b64Json = dataB64;
    } finally {
      clearTimeout(timer);
    }
  }

  const outputBytes = decodeBase64Chunked64KB(b64Json);
  await openAiOnlyEnv.R2_BUCKET.put(loaded.r2Key, outputBytes, {
    httpMetadata: {
      contentType: 'image/webp',
      cacheControl: IMMUTABLE_IMAGE_CACHE_CONTROL,
    },
  });

  return {
    imageUrl: `${r2PublicUrlPrefix}/${loaded.r2Key}`,
    byteLength: outputBytes.byteLength,
  };
}
