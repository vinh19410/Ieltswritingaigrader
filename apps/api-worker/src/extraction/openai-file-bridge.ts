import { HTTPException } from 'hono/http-exception';
import OpenAI, { toFile } from 'openai';
import {
  UPLOAD_PRESIGN_MAX_BYTES,
  type UploadPresignContentType,
} from '@writebuddy/contracts';
import type { WorkerEnv } from '../env';
import type { WorkerDeps } from '../types';
import {
  DOCX_MAX_EXTRACTED_CHARS,
  DocxExtractionError,
  DocxSizeLimitError,
  extractDocxFromStream,
} from './docx-stream-extractor';
import {
  buildGradingUploadPrefix,
  R2PresignKeyError,
  validateSafeObjectKey,
} from './r2-presigner';

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const OFFICIAL_OPENAI_BASE_URL = 'https://api.openai.com/v1';
const EXTRACTION_DEFAULT_MODEL = 'gpt-6-luna';
const EXTRACTION_MAX_COMPLETION_TOKENS = 8_000;
const EXTRACTION_TIMEOUT_MS = 120_000;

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

function normalizeExtractedText(raw: string): string {
  const normalized = raw.trim().slice(0, DOCX_MAX_EXTRACTED_CHARS).trim();
  if (!normalized) {
    throw new HTTPException(422, { message: 'No text could be extracted' });
  }
  return normalized;
}

async function cancelR2Body(body: ReadableStream<Uint8Array> | null): Promise<void> {
  if (!body) return;
  try {
    await body.cancel();
  } catch {
    // Ignore already-closed stream errors.
  }
}

async function extractBinaryViaOpenAi(
  input: ExtractFromR2Input,
  body: ReadableStream<Uint8Array>,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'extractViaOpenAiFileBridge'>,
): Promise<string> {
  if (deps?.extractViaOpenAiFileBridge) {
    const extracted = await deps.extractViaOpenAiFileBridge(
      { ...input, body },
      env,
    );
    return normalizeExtractedText(extracted);
  }

  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    await cancelR2Body(body);
    throw new HTTPException(503, { message: 'AI extraction service is not configured' });
  }

  const baseURL = env.OPENAI_BASE_URL?.trim() || OFFICIAL_OPENAI_BASE_URL;
  const model = env.OPENAI_MODEL?.trim() || EXTRACTION_DEFAULT_MODEL;
  const openai = new OpenAI({
    apiKey,
    baseURL,
    maxRetries: 0,
    timeout: EXTRACTION_TIMEOUT_MS,
    ...(deps?.fetchFn ? { fetch: deps.fetchFn } : {}),
  });

  const safeFilename = input.filename.replace(/[^\w.-]+/g, '_').slice(0, 120) || 'essay';
  const uploadable = await toFile(body, safeFilename, { type: input.contentType });
  const uploaded = await openai.files.create({
    file: uploadable,
    purpose: 'user_data',
  });

  try {
    const prompt = input.contentType.startsWith('image/')
      ? 'Extract the handwritten or typed IELTS essay text from this image.'
      : 'Extract the IELTS essay text from this PDF.';

    const completion = await openai.chat.completions.create({
      model,
      max_completion_tokens: EXTRACTION_MAX_COMPLETION_TOKENS,
      messages: [
        {
          role: 'system',
          content:
            'Extract all IELTS essay text verbatim from this image or document. Output only the essay text, no commentary.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'file', file: { file_id: uploaded.id } },
          ],
        },
      ],
    });

    const content = completion.choices[0]?.message?.content ?? '';
    return normalizeExtractedText(content);
  } finally {
    await openai.files.delete(uploaded.id).catch(() => undefined);
  }
}

export async function extractTextFromR2Upload(
  input: ExtractFromR2Input,
  env: WorkerEnv,
  deps?: Pick<WorkerDeps, 'fetchFn' | 'extractViaOpenAiFileBridge'>,
): Promise<string> {
  const safeKey = assertOwnedUploadKey(input.r2UploadKey, input.userId);
  if (!env.R2_BUCKET) {
    throw new HTTPException(503, { message: 'R2 storage binding is not configured' });
  }

  const obj = await env.R2_BUCKET.get(safeKey);
  if (!obj) {
    throw new HTTPException(404, { message: 'Uploaded file not found' });
  }

  if (obj.size > UPLOAD_PRESIGN_MAX_BYTES) {
    await cancelR2Body(obj.body);
    throw new HTTPException(413, { message: 'File must be under 10 MB' });
  }

  const isDocx =
    input.contentType === DOCX_MIME || input.filename.toLowerCase().endsWith('.docx');

  if (isDocx) {
    try {
      return await extractDocxFromStream(obj.body);
    } catch (err) {
      if (err instanceof DocxSizeLimitError) {
        throw new HTTPException(413, { message: err.message });
      }
      if (err instanceof DocxExtractionError) {
        throw new HTTPException(422, { message: err.message });
      }
      throw err;
    }
  }

  return extractBinaryViaOpenAi(input, obj.body, env, deps);
}
