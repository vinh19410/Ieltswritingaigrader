import { buildShareUrlPath } from "@writebuddy/contracts";

export function buildAbsoluteShareUrl(shareToken: string, origin = typeof window !== "undefined" ? window.location.origin : ""): string {
  const path = buildShareUrlPath(shareToken);
  return `${origin}${path}`;
}

export function canShareSubmission(submissionId: string | undefined | null): boolean {
  return Boolean(submissionId && submissionId.length > 0);
}
