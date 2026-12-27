import {
  parseVisualInventoryModelOutput,
  runValidatedWritingGeneration,
  VISUAL_INVENTORY_SCHEMA_VERSION,
  type Task1VisualInventory,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import { MAX_VISUAL_BYTES, type VisualHashIdentity } from '../extraction/visual-hash-stream';
import type { ChatCompletionResult, VisualInventoryLlmCallInput, WorkerDeps } from '../types';
import { encodeBytesToDataUrl, extractLocalMediaR2Key, readBoundedStream } from '../utils/local-dev';
import {
  createZeroRetryOpenAi,
  DEFAULT_GRADING_MODEL,
  OFFICIAL_OPENAI_BASE_URL,
} from '../workflows/grading-rewrite-openai';

const MAX_COMPLETION_TOKENS = 2_000;

const VISION_SYSTEM_PROMPT = [
  'Transcribe every visible label on this IELTS Task 1 visual.',
  'Return JSON: visualType (no-change|changes-over-time|map|process), features[{label, change, position?, timePoint?, from?, to?}], notes?.',
  'change must be appear|disappear|convert|unchanged.',
  'Copy labels verbatim. Do not invent features (no warehouse/kiln/visitor centre/car park unless that text is on the image).',
  'Do not invent numbers or percentages. Features must be specific, not generic (building/area/place).',
].join(' ');

function resolveVisionModel(env: WorkerEnv): string {
  return (
    env.OPENAI_VISION_MODEL?.trim() ||
    env.OPENAI_MODEL_TASK1?.trim() ||
    env.OPENAI_MODEL?.trim() ||
    DEFAULT_GRADING_MODEL
  );
}

/** A dedicated vision key never goes to OPENAI_BASE_URL, which belongs to OPENAI_API_KEY. */
function resolveVisionCredentials(env: WorkerEnv): { apiKey: string; baseURL: string } {
  const visionKey = env.OPENAI_VISION_API_KEY?.trim();
  const visionBaseUrl = env.OPENAI_VISION_BASE_URL?.trim();
  if (visionKey) {
    return { apiKey: visionKey, baseURL: visionBaseUrl || OFFICIAL_OPENAI_BASE_URL };
  }
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY or OPENAI_VISION_API_KEY is required to read Task 1 visuals');
  }
  return {
    apiKey,
    baseURL: visionBaseUrl || env.OPENAI_BASE_URL?.trim() || OFFICIAL_OPENAI_BASE_URL,
  };
}

/**
 * The provider downloads the image itself, which keeps the bytes out of Worker memory.
 * Local dev media on http://localhost is not reachable from outside, so it is sent inline.
 */
async function resolveModelImageUrl(env: WorkerEnv, visual: VisualHashIdentity): Promise<string> {
  const localKey = extractLocalMediaR2Key(visual.url, env);
  if (!localKey) return visual.url;

  const object = await env.R2_BUCKET?.get(localKey);
  if (!object) throw new Error('Local Task 1 image is missing from R2');
  const bytes = await readBoundedStream(object.body, MAX_VISUAL_BYTES);
  if (bytes === 'too_large') throw new Error('Local Task 1 image is too large');
  return encodeBytesToDataUrl(bytes, visual.contentType);
}

async function callVisionModel(
  env: WorkerEnv,
  deps: WorkerDeps | undefined,
  input: VisualInventoryLlmCallInput,
): Promise<ChatCompletionResult> {
  if (deps?.readTask1VisualWithOpenAi) return deps.readTask1VisualWithOpenAi(input, env);

  const { apiKey, baseURL } = resolveVisionCredentials(env);
  try {
    const response = await createZeroRetryOpenAi(apiKey, baseURL, deps).chat.completions.create({
      model: input.model,
      messages: [
        { role: 'system', content: input.system },
        {
          role: 'user',
          content: [
            { type: 'text', text: input.user },
            { type: 'image_url', image_url: { url: input.imageUrl } },
          ],
        },
      ],
      max_completion_tokens: MAX_COMPLETION_TOKENS,
      response_format: { type: 'json_object' },
    });
    return { content: response.choices[0]?.message?.content ?? '' };
  } catch (error) {
    // Some gateways echo the rejected key, and this message reaches the logs.
    if (error instanceof Error) error.message = error.message.replaceAll(apiKey, '[redacted]');
    throw error;
  }
}

export async function generateTask1VisualInventory(
  env: WorkerEnv,
  visual: VisualHashIdentity,
  deps?: WorkerDeps,
): Promise<Task1VisualInventory> {
  const model = resolveVisionModel(env);
  const imageUrl = await resolveModelImageUrl(env, visual);

  const { value } = await runValidatedWritingGeneration({
    callModel: async ({ attemptKind, previousIssues }) => {
      const repair =
        attemptKind === 'repair' && previousIssues.length > 0
          ? `\nRepair these issues: ${previousIssues.join(', ')}.`
          : '';
      const completion = await callVisionModel(env, deps, {
        model,
        system: VISION_SYSTEM_PROMPT,
        user: `Question: task1${repair}`,
        imageUrl,
      });
      return completion.content;
    },
    validate: parseVisualInventoryModelOutput,
  });

  return {
    ...value,
    imageContentHash: visual.contentHash,
    imageUrl: visual.url,
    generatedAt: deps?.now ? deps.now() : new Date(),
    version: VISUAL_INVENTORY_SCHEMA_VERSION,
  };
}
