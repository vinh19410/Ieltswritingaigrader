import { createHash } from 'node:crypto';
import {
  validateConfiguredMultimodalSource,
  type ConfiguredMultimodalSourcePolicyOptions,
} from '../ielts-writing-framework/multimodal-source-policy';

const MAX_VISUAL_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const VISUAL_FETCH_TIMEOUT_MS = 5_000;

export interface QuestionVisualContentIdentity {
  contentHash: string;
  dataUrl: string;
  url: string;
}

export type QuestionVisualContentResolver = (
  imageUrl: string,
  policy: ConfiguredMultimodalSourcePolicyOptions,
) => Promise<QuestionVisualContentIdentity | undefined>;

export async function resolveQuestionVisualContentIdentity(
  imageUrl: string,
  policy: ConfiguredMultimodalSourcePolicyOptions,
  fetchImpl: typeof fetch = fetch,
): Promise<QuestionVisualContentIdentity | undefined> {
  const initial = validateConfiguredMultimodalSource(imageUrl, policy);
  if (!initial.ok) return undefined;

  const canonicalUrl = initial.url;
  let currentUrl = initial.url;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VISUAL_FETCH_TIMEOUT_MS);
  try {
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
      const response = await fetchImpl(currentUrl, {
        redirect: 'manual',
        signal: controller.signal,
      });

      if (isRedirect(response.status)) {
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || redirects === MAX_REDIRECTS) return undefined;
        const redirected = validateConfiguredMultimodalSource(
          new URL(location, currentUrl).toString(),
          policy,
        );
        if (!redirected.ok) return undefined;
        currentUrl = redirected.url;
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel();
        return undefined;
      }
      if (!response.body) return undefined;
      const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
      if (!contentType.startsWith('image/')) {
        await response.body.cancel();
        return undefined;
      }

      const contentLength = Number(response.headers.get('content-length'));
      if (Number.isFinite(contentLength) && contentLength > MAX_VISUAL_BYTES) {
        await response.body.cancel();
        return undefined;
      }

      const content = await readBoundedBody(response.body);
      return content ? {
        contentHash: content.contentHash,
        dataUrl: `data:${contentType};base64,${content.bytes.toString('base64')}`,
        url: canonicalUrl,
      } : undefined;
    }
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }

  return undefined;
}

async function readBoundedBody(
  body: ReadableStream<Uint8Array>,
): Promise<{ bytes: Buffer; contentHash: string } | undefined> {
  const hash = createHash('sha256');
  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_VISUAL_BYTES) {
        await reader.cancel();
        return undefined;
      }
      hash.update(value);
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return totalBytes > 0
    ? { bytes: Buffer.concat(chunks, totalBytes), contentHash: hash.digest('hex') }
    : undefined;
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}
