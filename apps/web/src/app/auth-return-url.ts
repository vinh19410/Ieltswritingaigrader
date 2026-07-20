const SAFE_RETURN_PREFIXES = [
  "/",
  "/questions",
  "/submit/",
  "/results",
  "/full-test",
  "/submissions",
  "/shared/",
  "/tracking",
  "/leaderboard",
  "/profile",
  "/plans",
  "/checkout",
  "/onboarding",
  "/privacy",
  "/terms",
];

function isKnownAppPath(pathname: string): boolean {
  return SAFE_RETURN_PREFIXES.some((prefix) => (
    prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(prefix)
  ));
}

export function sanitizeAuthReturnUrl(value: string | undefined, fallback = "/questions"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }

  try {
    const parsed = new URL(value, window.location.origin);
    if (parsed.origin !== window.location.origin || !isKnownAppPath(parsed.pathname)) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
