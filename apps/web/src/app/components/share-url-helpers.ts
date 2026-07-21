import { buildShareUrlPath } from "@writebuddy/contracts";

export function buildAbsoluteShareUrl(shareToken: string, origin = typeof window !== "undefined" ? window.location.origin : ""): string {
  const path = buildShareUrlPath(shareToken);
  return `${origin}${path}`;
}

export function canShareSubmission(submissionId: string | undefined | null): boolean {
  return Boolean(submissionId && submissionId.length > 0);
}

/** Gates owner-facing Share CTAs on result pages (not shared read-only views). */
export function shouldShowResultShareActions(input: {
  submissionId?: string | null;
  readOnly?: boolean;
}): boolean {
  return !input.readOnly && canShareSubmission(input.submissionId);
}

/**
 * Gates the "open shared page" action inside ShareSubmissionDialog.
 * Only when share is enabled and the current token is a non-empty string.
 */
export function shouldShowOpenSharedSubmissionAction(input: {
  enabled?: boolean | null;
  shareToken?: string | null;
}): boolean {
  return Boolean(input.enabled) && typeof input.shareToken === "string" && input.shareToken.length > 0;
}
