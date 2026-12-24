/**
 * Mask capability tokens before third-party analytics sees the path. A path inside a
 * `returnUrl` has its slashes encoded, more than once if one `returnUrl` is inside another.
 */
export function maskSharedPathname(pathname: string): string {
  return pathname
    .replace(/\/(shared-submissions|shared)\/[^/?#\s]+/gu, "/$1/:shareToken")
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
  const clone: T = {
    ...event,
    request: event.request
      ? { ...event.request, ...(event.request.headers ? { headers: { ...event.request.headers } } : {}) }
      : event.request,
    extra: event.extra ? { ...event.extra } : event.extra,
    tags: event.tags ? { ...event.tags } : event.tags,
    breadcrumbs: event.breadcrumbs ? event.breadcrumbs.map((b) => ({ ...b, data: b.data ? { ...b.data } : b.data })) : event.breadcrumbs,
    contexts: event.contexts ? { ...event.contexts } : event.contexts,
    exception: event.exception ? structuredClone(event.exception) : event.exception,
  };

  if (clone.request?.url) {
    clone.request.url = maskSharedLocation(clone.request.url);
  }
  scrubObjectStrings(clone.request?.headers);
  if (typeof clone.transaction === "string") {
    clone.transaction = scrubSharedTokenText(clone.transaction);
  }
  if (typeof clone.message === "string") {
    clone.message = scrubSharedTokenText(clone.message);
  }
  // Sentry names the page address as the file of an error that has no stack.
  scrubObjectStrings(clone.exception);
  scrubObjectStrings(clone.extra);
  scrubObjectStrings(clone.tags);
  scrubObjectStrings(clone.contexts);
  if (clone.breadcrumbs) {
    for (const crumb of clone.breadcrumbs) {
      if (typeof crumb.message === "string") {
        crumb.message = scrubSharedTokenText(crumb.message);
      }
      scrubObjectStrings(crumb.data);
    }
  }
  return clone;
}

function scrubObjectStrings(value: unknown): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const item = value[i];
      if (typeof item === "string") value[i] = scrubSharedTokenText(item);
      else scrubObjectStrings(item);
    }
    return;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const current = record[key];
    if (typeof current === "string") record[key] = scrubSharedTokenText(current);
    else scrubObjectStrings(current);
  }
}

function scrubSharedTokenText(value: string): string {
  return maskSharedPathname(value).replace(AUTH_CODE_PARAM_PATTERN, "$1:redacted");
}
