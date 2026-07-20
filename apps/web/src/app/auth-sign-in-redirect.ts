import { sanitizeAuthReturnUrl } from "./auth-return-url";

export function buildSignInRedirectHref(
  currentPath = typeof window !== "undefined"
    ? `${window.location.pathname}${window.location.search}${window.location.hash}`
    : "/questions",
): string {
  const returnUrl = sanitizeAuthReturnUrl(currentPath);
  return `/sign-in?returnUrl=${encodeURIComponent(returnUrl)}`;
}
