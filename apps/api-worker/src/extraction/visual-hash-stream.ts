import { createHash } from 'node:crypto';
import {
  validateConfiguredMultimodalSource,
  type ConfiguredMultimodalSourcePolicyOptions,
} from '@writebuddy/domain';
import type { FetchFn } from '../types';
import { extractLocalMediaR2Key } from '../utils/local-dev';

export const MAX_VISUAL_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_VISUAL_REDIRECTS = 3;
const VISUAL_FETCH_TIMEOUT_MS = 5_000;

export interface LocalDevR2Options {
  enabled: boolean;
  bucket?: R2Bucket;
}

export interface VisualHashIdentity {
  contentHash: string;
  url: string;
  contentType: string;
  byteLength: number;
}

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function cancelBodySafely(body: ReadableStream<Uint8Array> | null): Promise<void> {
  if (!body) return;
  try {
    await body.cancel();
  } catch {
    // Ignore already-closed stream cancellation errors.
  }
}

async function hashBoundedStream(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<{ contentHash: string; byteLength: number } | undefined> {
  const hash = createHash('sha256');
  const reader = body.getReader();
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return undefined;
      }

      // Hash chunk directly and discard — ZERO Buffer.concat, ZERO base64 in RAM.
      hash.update(value);
    }
  } finally {
    reader.releaseLock();
  }

  return totalBytes > 0
    ? { contentHash: hash.digest('hex'), byteLength: totalBytes }
    : undefined;
}

/**
 * Streaming SHA-256 visual identity resolver (Zero-OOM 128 MB).
 * - Validates host/protocol via `validateConfiguredMultimodalSource` from `@writebuddy/domain`.
 * - Follows <= 3 manual redirects, re-validating every hop against host policy.
 * - Enforces `image/*` content-type and <= 5 MB cap, canceling streams immediately on violation.
 * - Computes SHA-256 incrementally without buffering chunks or allocating base64 strings.
 */
export async function resolveVisualHashStream(
  imageUrl: string,
  policy: ConfiguredMultimodalSourcePolicyOptions,
  fetchImpl: FetchFn = fetch,
  localDevR2?: LocalDevR2Options,
): Promise<VisualHashIdentity | undefined> {
  if (localDevR2?.enabled && localDevR2.bucket) {
    const localKey = extractLocalMediaR2Key(imageUrl, {
      LOCAL_DEV_MODE: 'true',
      R2_PUBLIC_URL: policy.r2PublicUrl,
    });
    if (localKey) {
      const obj = await localDevR2.bucket.get(localKey);
      if (!obj) return undefined;
      const contentType =
        obj.httpMetadata?.contentType?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
      if (!contentType.startsWith('image/') || obj.size > MAX_VISUAL_BYTES) {
        await cancelBodySafely(obj.body);
        return undefined;
      }
      const hashed = await hashBoundedStream(obj.body, MAX_VISUAL_BYTES);
      if (!hashed) return undefined;
      return { contentHash: hashed.contentHash, url: imageUrl, contentType, byteLength: hashed.byteLength };
    }
  }

  const initial = validateConfiguredMultimodalSource(imageUrl, policy);
  if (!initial.ok) return undefined;

  const canonicalUrl = initial.url;
  let currentUrl = initial.url;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VISUAL_FETCH_TIMEOUT_MS);

  try {
    for (let redirects = 0; redirects <= MAX_VISUAL_REDIRECTS; redirects += 1) {
      const response = await fetchImpl(currentUrl, {
        redirect: 'manual',
        signal: controller.signal,
      });

      if (isRedirectStatus(response.status)) {
        const location = response.headers.get('location');
        await cancelBodySafely(response.body);
        if (!location || redirects === MAX_VISUAL_REDIRECTS) return undefined;

        let nextTarget: string;
        try {
          nextTarget = new URL(location, currentUrl).toString();
        } catch {
          return undefined;
        }
        const redirected = validateConfiguredMultimodalSource(nextTarget, policy);
        if (!redirected.ok) return undefined;
        currentUrl = redirected.url;
        continue;
      }

      if (!response.ok || !response.body) {
        await cancelBodySafely(response.body);
        return undefined;
      }

      const contentType =
        response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
      if (!contentType.startsWith('image/')) {
        await cancelBodySafely(response.body);
        return undefined;
      }

      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader !== null) {
        const contentLength = Number(contentLengthHeader);
        if (Number.isFinite(contentLength) && contentLength > MAX_VISUAL_BYTES) {
          await cancelBodySafely(response.body);
          return undefined;
        }
      }

      const hashed = await hashBoundedStream(response.body, MAX_VISUAL_BYTES);
      if (!hashed) return undefined;

      return {
        contentHash: hashed.contentHash,
        url: canonicalUrl,
        contentType,
        byteLength: hashed.byteLength,
      };
    }
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }

  return undefined;
}
