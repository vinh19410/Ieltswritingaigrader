import OpenAI, { toFile } from 'openai';

/** Dedicated image-edit client: longer timeout than grading, no SDK retries (avoid double-bill). */
export const GPT_IMAGE_2_OPENAI_TIMEOUT_MS = 180_000;
export const GPT_IMAGE_2_OPENAI_MAX_RETRIES = 0;
export const GPT_IMAGE_2_MODEL = 'gpt-image-2';
export const GPT_IMAGE_2_QUALITY = 'medium' as const;
export const GPT_IMAGE_2_SIZE = 'auto' as const;
export const GPT_IMAGE_2_OUTPUT_FORMAT = 'png' as const;

/**
 * Fixed English prompt — never user-editable in v1.
 * Avoid words that encourage redraw/improve; preserve exam chart numbers.
 */
export const WATERMARK_REMOVAL_PROMPT = [
  'Remove only semi-transparent watermark text and logo overlays from this exam chart/table image.',
  'Preserve every chart/table number, axis label, legend, title, grid line, geometry, and color pixel-faithfully.',
  'Reconstruct only the local background under the watermark from neighboring pixels.',
  'Do not invent, estimate, correct, re-typeset, re-layout, crop, or add any text or data.',
].join(' ');

/**
 * Minimal surface used by the helper. Structured so the real OpenAI client
 * is assignable (literal union params), while unit tests can still inject a
 * narrow mock without network.
 */
export type GptImage2EditParams = {
  model: string;
  image: Awaited<ReturnType<typeof toFile>>;
  prompt: string;
  quality?: 'standard' | 'low' | 'medium' | 'high' | 'auto' | null;
  size?: '256x256' | '512x512' | '1024x1024' | '1536x1024' | '1024x1536' | 'auto' | null;
  output_format?: 'png' | 'jpeg' | 'webp' | null;
  n?: number | null;
};

export type GptImage2EditClient = {
  images: {
    edit: (body: GptImage2EditParams) => Promise<{
      data?: Array<{ b64_json?: string | null } | undefined> | null;
      usage?: unknown;
    }>;
  };
};

export type RemoveWatermarkViaGptImage2Deps = {
  client: GptImage2EditClient;
  toFileFn?: typeof toFile;
  model?: string;
  quality?: typeof GPT_IMAGE_2_QUALITY;
  size?: typeof GPT_IMAGE_2_SIZE;
  outputFormat?: typeof GPT_IMAGE_2_OUTPUT_FORMAT;
  prompt?: string;
};

export type EnvReader = (key: string) => string | undefined;

/**
 * Build a dedicated OpenAI client for admin GPT image edit.
 * Lazy callers should only invoke this when remove-watermark runs (not at module boot).
 */
export function createGptImage2OpenAiClient(getEnv: EnvReader = (key) => process.env[key]): OpenAI {
  const apiKey = getEnv('OPENAI_API_KEY')?.trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is required for GPT Image watermark removal');
  }
  const baseURL = getEnv('OPENAI_BASE_URL')?.trim() || undefined;
  return new OpenAI({
    apiKey,
    baseURL,
    timeout: GPT_IMAGE_2_OPENAI_TIMEOUT_MS,
    maxRetries: GPT_IMAGE_2_OPENAI_MAX_RETRIES,
  });
}

function detectImageMimeAndName(buffer: Buffer): { type: string; name: string } {
  // JPEG magic: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { type: 'image/jpeg', name: 'source.jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { type: 'image/webp', name: 'source.webp' };
  }
  // Default PNG (YouPass / R2 cleaned assets are PNG)
  return { type: 'image/png', name: 'source.png' };
}

/**
 * Pure buffer-in → buffer-out dewatermark via OpenAI Images Edit (`gpt-image-2`).
 * Injectable client for unit tests (no network).
 */
export async function removeWatermarkViaGptImage2(
  buffer: Buffer,
  deps: RemoveWatermarkViaGptImage2Deps,
): Promise<Buffer> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Image buffer is empty');
  }

  const {
    client,
    toFileFn = toFile,
    model = GPT_IMAGE_2_MODEL,
    quality = GPT_IMAGE_2_QUALITY,
    size = GPT_IMAGE_2_SIZE,
    outputFormat = GPT_IMAGE_2_OUTPUT_FORMAT,
    prompt = WATERMARK_REMOVAL_PROMPT,
  } = deps;

  const { type, name } = detectImageMimeAndName(buffer);
  const image = await toFileFn(buffer, name, { type });

  const response = await client.images.edit({
    model,
    image,
    prompt,
    quality,
    size,
    output_format: outputFormat,
    n: 1,
  });

  const b64 = response.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error('OpenAI images.edit returned no b64_json image data');
  }

  return Buffer.from(b64, 'base64');
}

/** Factory used by admin service: creates client lazily from env on each call site. */
export type RemoveWatermarkFn = (buffer: Buffer) => Promise<Buffer>;

export function createDefaultRemoveWatermarkViaGptImage2(
  getEnv: EnvReader = (key) => process.env[key],
): RemoveWatermarkFn {
  let client: GptImage2EditClient | undefined;
  return async (buffer: Buffer) => {
    // OpenAI.images.edit accepts a broader param set; our helper only needs
    // the narrow GptImage2EditParams surface (assignable at the call site).
    client ??= createGptImage2OpenAiClient(getEnv) as unknown as GptImage2EditClient;
    return removeWatermarkViaGptImage2(buffer, { client });
  };
}
