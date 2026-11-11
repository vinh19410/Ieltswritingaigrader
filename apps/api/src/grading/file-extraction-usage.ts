import OpenAI from 'openai';
import type { AiFailureCode } from '../ai-usage-log/ai-usage-log.types';

export interface ExtractionTokenCounts {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
}

export type ExtractionUsageOutcome =
  | { readonly success: true }
  | { readonly success: false; readonly error: string; readonly failureCode: AiFailureCode };

export const ZERO_EXTRACTION_TOKENS: ExtractionTokenCounts = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
};

/**
 * Coerces OpenAI or compatible-gateway token counters to finite non-negative
 * integers so malformed proxy fields never store strings, negatives, or NaN in
 * `ai_usage_logs`.
 */
export function toNonNegativeTokenCount(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.trunc(value);
  }
  return 0;
}

/**
 * Reads prompt, completion, and total token counts from an OpenAI completion
 * `usage` payload, computing `promptTokens + completionTokens` when
 * `total_tokens` is omitted.
 */
export function readExtractionUsageTokens(
  usage:
    | {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        total_tokens?: unknown;
      }
    | null
    | undefined,
): ExtractionTokenCounts {
  const promptTokens = toNonNegativeTokenCount(usage?.prompt_tokens);
  const completionTokens = toNonNegativeTokenCount(usage?.completion_tokens);
  const rawTotal = usage?.total_tokens;
  const totalTokens =
    rawTotal !== undefined && rawTotal !== null
      ? toNonNegativeTokenCount(rawTotal)
      : promptTokens + completionTokens;
  return { promptTokens, completionTokens, totalTokens };
}

/**
 * Formats provider errors for persistence in `ai_usage_logs.error` without
 * echoing upstream error bodies, proxy URLs (`OPENAI_BASE_URL`), bearer tokens,
 * or base64 data URIs.
 *
 * Subclass order matters: `APIConnectionTimeoutError` extends
 * `APIConnectionError`, which extends `APIError`.
 */
export function formatExtractionProviderError(err: unknown): string {
  if (err instanceof OpenAI.APIConnectionTimeoutError) {
    return 'OpenAI request timed out';
  }
  if (err instanceof OpenAI.APIConnectionError) {
    return 'OpenAI connection error';
  }
  if (err instanceof OpenAI.APIError) {
    const status = err.status ?? 'unknown';
    const code = err.code ?? 'unknown';
    const type = err.type ?? 'unknown';
    return `OpenAI APIError status=${status} code=${code} type=${type}`;
  }
  const rawMessage = err instanceof Error ? err.message : String(err);
  return rawMessage
    .replace(/https?:\/\/\S+/gi, '[redacted-url]')
    .replace(/data:\S+/gi, '[redacted-data-uri]')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, 'sk-[redacted]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]');
}

export function classifyExtractionProviderFailure(err: unknown): ExtractionUsageOutcome {
  const timedOut =
    err instanceof OpenAI.APIConnectionTimeoutError ||
    (err instanceof OpenAI.APIError && (err.status === 408 || err.status === 504));
  return {
    success: false,
    error: formatExtractionProviderError(err),
    failureCode: timedOut ? 'timeout' : 'provider',
  };
}
