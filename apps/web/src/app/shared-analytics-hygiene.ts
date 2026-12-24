/**
 * Mask capability tokens before third-party analytics sees the path. A path inside a
 * `returnUrl` has its slashes encoded, more than once if one `returnUrl` is inside another.
 * The router ignores case in paths, so `/SHARED/<code>` opens a shared page too.
 */
export function maskSharedPathname(pathname: string): string {
  return pathname
    .replace(/\/(shared-submissions|shared)\/[^/?#\s]+/giu, "/$1/:shareToken")
    .replace(/(%(?:25)*2F(?:shared-submissions|shared)%(?:25)*2F)[^/?#&%\s]+/giu, "$1:shareToken");
}

/** Whether the address has a share code or the maintenance key. Keep in sync with index.html. */
export function hasSecretInAddress(href: string): boolean {
  return /(\/|%(25)*2F)shared(\/|%(25)*2F)|maintenance_bypass/iu.test(href);
}

export function maskSharedLocation(url: string, origin = typeof window !== "undefined" ? window.location.origin : ""): string {
  try {
    const parsed = new URL(url, origin || "https://app.local");
    parsed.pathname = maskSharedPathname(parsed.pathname);
    // Drop query/hash — share tokens must not ride along.
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return maskSharedPathname(url);
  }
}

export function maskSharedAnalyticsPath(shareToken: string): void {
  if (typeof window === "undefined") return;
  const maskedPath = maskSharedPathname(`/shared/${shareToken}`);
  const maskedLocation = `${window.location.origin}${maskedPath}`;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag === "function") {
    gtag("event", "page_view", {
      page_path: maskedPath,
      page_location: maskedLocation,
      page_title: document.title,
    });
  }
  // Not to Facebook: its script adds the real address to every event.
}

/** One-time codes and nonces that auth links carry in their query or fragment. */
const AUTH_CODE_PARAM_PATTERN = /([?&#](?:ott|token|nonce)=)[^&#\s"']+/giu;

type SentryLikeEvent = {
  request?: { url?: string; headers?: Record<string, string> };
  transaction?: string;
  message?: string;
  exception?: object;
  extra?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  breadcrumbs?: Array<{ data?: Record<string, unknown>; message?: string }>;
  contexts?: Record<string, unknown>;
};

export function scrubSharedTokenFromSentryEvent<T extends SentryLikeEvent>(event: T): T {
  const request = maskedCopy(event.request);
  if (request?.url && event.request?.url) request.url = maskSharedLocation(event.request.url);

  return {
    ...event,
    request,
    transaction: maskedCopy(event.transaction),
    message: maskedCopy(event.message),
    // Sentry names the page address as the file of an error that has no stack.
    exception: maskedCopy(event.exception),
    extra: maskedCopy(event.extra),
    tags: maskedCopy(event.tags),
    contexts: maskedCopy(event.contexts),
    breadcrumbs: maskedCopy(event.breadcrumbs),
  };
}

/**
 * Copies the value with every string in it masked. Not `structuredClone`: some browsers do
 * not have it, and it throws on functions, which would replace the error being reported.
 */
function maskedCopy<T>(value: T, copies = new WeakMap<object, unknown>()): T {
  if (typeof value === "string") return scrubSharedTokenText(value) as T;
  if (!value || typeof value !== "object") return value;
  const known = copies.get(value);
  if (known) return known as T;

  const copy = (Array.isArray(value) ? [] : {}) as Record<string, unknown>;
  // Before its contents, which may refer back to it.
  copies.set(value, copy);
  for (const [key, item] of Object.entries(value)) copy[key] = maskedCopy(item, copies);
  return copy as T;
}

function scrubSharedTokenText(value: string): string {
  return maskSharedPathname(value).replace(AUTH_CODE_PARAM_PATTERN, "$1:redacted");
}
