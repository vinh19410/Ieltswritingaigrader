// Generic "fetch JSON with retry + fail-loud source-block detection" helper,
// factored out of crawl-youpass.ts to keep that file focused on YouPass
// page/record mapping. Used by fetchPage there, but has no YouPass-specific
// knowledge itself (only the caller-supplied error label does).

// Thrown when the source itself is blocking/rejecting us (403, or a body that
// isn't JSON — the shape Cloudflare's challenge page returns). Retrying this
// immediately would just hammer a source that already said "no"; fail loud
// instead so the caller aborts the run and an admin investigates.
export class YoupassSourceBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'YoupassSourceBlockedError';
  }
}

// Backoff delays (ms) applied between retry attempts on transient failures.
// Mutable module state so tests can shrink them to near-zero instead of
// waiting real seconds; production keeps the 1s/2s/4s default.
let retryDelaysMs = [1000, 2000, 4000];

export function setYoupassRetryDelaysMsForTesting(delaysMs: number[]): void {
  retryDelaysMs = delaysMs;
}

async function fetchJsonOnce<T>(url: string, label: string): Promise<T> {
  const res = await fetch(url);

  if (res.status === 403) {
    throw new YoupassSourceBlockedError(
      `YouPass trả HTTP 403 ở ${label} — YouPass có thể đã bật Cloudflare, cần admin kiểm tra nguồn.`,
    );
  }

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on ${label}`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new YoupassSourceBlockedError(
      `YouPass trả response không phải JSON ở ${label} (content-type: "${contentType}") — YouPass có thể đã bật Cloudflare.`,
    );
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new YoupassSourceBlockedError(
      `YouPass trả body không parse được JSON ở ${label} — YouPass có thể đã bật Cloudflare.`,
    );
  }
}

// Retries transient failures (network errors, non-2xx other than 403) with
// backoff; fails loud immediately on a detected source block (no point
// retrying a Cloudflare challenge) and after the retry budget is exhausted.
export async function fetchJsonWithRetry<T>(url: string, label: string): Promise<T> {
  const maxAttempts = retryDelaysMs.length + 1;
  let lastError: Error = new Error(`Failed to fetch ${label}`);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fetchJsonOnce<T>(url, label);
    } catch (error) {
      lastError = error as Error;

      if (lastError instanceof YoupassSourceBlockedError || attempt === maxAttempts) {
        throw lastError;
      }

      await sleep(retryDelaysMs[attempt - 1]);
    }
  }

  throw lastError;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
