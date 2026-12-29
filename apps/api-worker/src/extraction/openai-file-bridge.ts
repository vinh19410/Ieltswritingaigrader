import { HTTPException } from 'hono/http-exception';
import { UPLOAD_PRESIGN_MAX_BYTES } from '@writebuddy/contracts';
import OpenAI, { toFile } from 'openai';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import {
  encodeBytesToDataUrl,
  isLocalDevEnabled,
  readBoundedStream,
} from '../utils/local-dev';
import { redactApiKey } from '../workflows/grading-rewrite-openai';
import { DOCX_MAX_EXTRACTED_CHARS } from './docx-stream-extractor';
import {
  createR2PresignedGetUrl,
  DEFAULT_PRESIGN_GET_EXPIRES_SECONDS,
  R2PresignConfigError,
  R2PresignKeyError,
} from './r2-presigner';
import {
  cancelR2Body,
  getValidatedR2Upload,
  headValidatedR2Upload,
  type ExtractFromR2Input,
} from './r2-upload-validator';

export {
  assertOwnedUploadKey,
  DOCX_MIME,
  prepareR2UploadForGrading,
  type ExtractFromR2Input,
} from './r2-upload-validator';

const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const EXTRACTION_DEFAULT_MODEL = 'gpt-6-luna';
const EXTRACTION_MAX_COMPLETION_TOKENS = 8_000;
const EXTRACTION_TIMEOUT_MS = 120_000;
const EXTRACTION_SYSTEM_PROMPT =
  'Extract all IELTS essay text verbatim from this image or document. Output only the essay text, no commentary.';

export type ExtractionEnv = Omit<WorkerEnv, 'DB'>;

function normalizeExtractedText(raw: string): string {
  const normalized = raw.trim().slice(0, DOCX_MAX_EXTRACTED_CHARS).trim();
  if (!normalized) throw new HTTPException(422, { message: 'No text could be extracted' });
  return normalized;
}

function createExtractionOpenAi(env: ExtractionEnv, deps?: Pick<WorkerDeps, 'fetchFn'>) {
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new HTTPException(503, { message: 'AI extraction service is not configured' });
  }
  return {
    model: env.OPENAI_MODEL?.trim() || EXTRACTION_DEFAULT_MODEL,
    client: new OpenAI({
      apiKey,
      baseURL: env.OPENAI_BASE_URL?.trim() || OFFICIAL_OPENAI_BASE_URL,
      maxRetries: 0,
      timeout: EXTRACTION_TIMEOUT_MS,
      ...(deps?.fetchFn ? { fetch: deps.fetchFn } : {}),
    }),
  };
}

async function extractImageViaPresignedGet(
  input: ExtractFromR2Input,
  env: ExtractionEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'extractViaOpenAiFileBridge'>,
): Promise<string> {
  const { safeKey } = await headValidatedR2Upload(input, env);

  let presignedGetUrl: string;
  try {
    const signed = await createR2PresignedGetUrl(
      { objectKey: safeKey, expiresInSeconds: DEFAULT_PRESIGN_GET_EXPIRES_SECONDS },
      env,
    );
    presignedGetUrl = signed.url;
  } catch (err) {
    if (err instanceof R2PresignConfigError) {
      if (!isLocalDevEnabled(env)) {
        throw new HTTPException(503, { message: 'R2 presign credentials are not configured' });
      }
      const { obj } = await getValidatedR2Upload(input, env);
      const bytes = await readBoundedStream(obj.body, UPLOAD_PRESIGN_MAX_BYTES);
      if (bytes === 'too_large') {
        throw new HTTPException(413, { message: 'File must be under 10 MB' });
      }
      presignedGetUrl = encodeBytesToDataUrl(bytes, input.contentType);
    } else if (err instanceof R2PresignKeyError) {
      throw new HTTPException(400, { message: err.message });
    } else {
      throw err;
    }
  }

  if (deps?.extractViaOpenAiFileBridge) {
    const text = await deps.extractViaOpenAiFileBridge(
      { ...input, r2UploadKey: safeKey, presignedGetUrl },
      env as WorkerEnv,
    );
    return normalizeExtractedText(text);
  }

  const { client, model } = createExtractionOpenAi(env, deps);
  const completion = await client.chat.completions.create({
    model,
    max_completion_tokens: EXTRACTION_MAX_COMPLETION_TOKENS,
    messages: [
      { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Extract the handwritten or typed IELTS essay text from this image.' },
          { type: 'image_url', image_url: { url: presignedGetUrl, detail: 'high' } },
        ],
      },
    ],
  });
  return normalizeExtractedText(completion.choices[0]?.message?.content ?? '');
}

async function extractPdfViaOpenAiFiles(
  input: ExtractFromR2Input,
  env: ExtractionEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'extractViaOpenAiFileBridge'>,
): Promise<string> {
  const { safeKey, obj } = await getValidatedR2Upload(input, env);

  if (deps?.extractViaOpenAiFileBridge) {
    const text = await deps.extractViaOpenAiFileBridge(
      { ...input, r2UploadKey: safeKey, body: obj.body },
      env as WorkerEnv,
    );
    return normalizeExtractedText(text);
  }

  let client: OpenAI;
  let model: string;
  try {
    ({ client, model } = createExtractionOpenAi(env, deps));
  } catch (err) {
    await cancelR2Body(obj.body);
    throw err;
  }

  const safeFilename = input.filename.replace(/[^\w.-]+/g, '_').slice(0, 120) || 'essay.pdf';
  const uploadable = await toFile(obj.body, safeFilename, { type: input.contentType });
  const uploaded = await client.files.create({ file: uploadable, purpose: 'user_data' });

  try {
    const completion = await client.chat.completions.create({
      model,
      max_completion_tokens: EXTRACTION_MAX_COMPLETION_TOKENS,
      messages: [
        { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extract the IELTS essay text from this PDF.' },
            { type: 'file', file: { file_id: uploaded.id } },
          ],
        },
      ],
    });
    return normalizeExtractedText(completion.choices[0]?.message?.content ?? '');
  } finally {
    await client.files.delete(uploaded.id).catch(() => undefined);
  }
}

/**
 * Step 2 (`call-openai`, 0 D1, maxRetries: 0):
 * - Images (`image/png`, `image/jpeg`, `image/webp`): R2 `head()` + presigned GET (180s) + `type: 'image_url'`.
 * - PDF (`application/pdf`): `openai.files.create` + `type: 'file'` + `finally` delete.
 * - Error messages leave without the API key, because the workflow stores them in D1.
 */
export async function extractBinaryViaOpenAi(
  input: ExtractFromR2Input,
  env: ExtractionEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'extractViaOpenAiFileBridge'>,
): Promise<string> {
  try {
    return input.contentType.startsWith('image/')
      ? await extractImageViaPresignedGet(input, env, deps)
      : await extractPdfViaOpenAiFiles(input, env, deps);
  } catch (error) {
    throw redactApiKey(error, env.OPENAI_API_KEY?.trim());
  }
}
