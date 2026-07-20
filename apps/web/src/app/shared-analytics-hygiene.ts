/** Mask capability tokens before third-party analytics sees the path. */
export function maskSharedPathname(pathname: string): string {
  return pathname.replace(/^\/shared\/[^/]+/u, "/shared/:shareToken");
}

export function maskSharedAnalyticsPath(shareToken: string): void {
  if (typeof window === "undefined") return;
  const masked = maskSharedPathname(`/shared/${shareToken}`);
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag === "function") {
    gtag("config", "G-H9EJ1RBPK2", { page_path: masked });
  }
  const fbq = (window as unknown as { fbq?: (...args: unknown[]) => void }).fbq;
  if (typeof fbq === "function") {
    fbq("track", "PageView", { page_path: masked });
  }
}

export function scrubSharedTokenFromSentryEvent<T extends { request?: { url?: string }; transaction?: string }>(
  event: T,
): T {
  const clone = { ...event };
  if (clone.request?.url) {
    clone.request = {
      ...clone.request,
      url: clone.request.url.replace(/\/shared\/[^/?#]+/gu, "/shared/:shareToken"),
    };
  }
  if (typeof clone.transaction === "string") {
    clone.transaction = clone.transaction.replace(/\/shared\/[^/?#]+/gu, "/shared/:shareToken");
  }
  return clone;
}
