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

/** Where to go once onboarding is done; never back into onboarding itself. */
export function sanitizeOnboardingReturnUrl(value: string | undefined): string {
  const returnUrl = sanitizeAuthReturnUrl(value);
  return returnUrl.startsWith("/onboarding") ? "/questions" : returnUrl;
}

/** The `returnUrl` to hand on to the next page, or none when the user did not ask for a page. */
export function forwardReturnUrl(value: string | undefined): { returnUrl?: string } {
  return value ? { returnUrl: sanitizeAuthReturnUrl(value) } : {};
}
