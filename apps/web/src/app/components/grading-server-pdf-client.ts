import {
  SERVER_PDF_DISABLED_CODE,
  type GradingPdfScopeType,
} from "@writebuddy/contracts";
import {
  emailGradingPdf,
  emailGradingReport,
  ensureGradingPdf,
  GradingEmailError,
  type GradingPdfScopeRequest,
} from "../api-client";

export function isServerPdfDisabledError(error: unknown): boolean {
  return error instanceof GradingEmailError && error.code === SERVER_PDF_DISABLED_CODE;
}

export function buildGradingPdfScope(input: {
  mode: "single" | "full-test";
  submissionId?: string;
  fullTestSessionId?: string | null;
}): GradingPdfScopeRequest | null {
  if (input.mode === "full-test") {
    if (!input.fullTestSessionId) return null;
    return { scopeType: "full-test" satisfies GradingPdfScopeType, scopeId: input.fullTestSessionId };
  }
  if (!input.submissionId) return null;
  return { scopeType: "submission", scopeId: input.submissionId };
}

/**
 * Prefer the server path. When the deployment has no R2 config, the API returns
 * SERVER_PDF_DISABLED and the caller falls back to the existing client renderer.
 */
export async function tryEmailServerGradingReport(
  scope: GradingPdfScopeRequest,
): Promise<"sent" | "disabled"> {
  try {
    await emailGradingReport(scope);
    return "sent";
  } catch (error) {
    if (isServerPdfDisabledError(error)) return "disabled";
    throw error;
  }
}

export async function tryOpenServerGradingPdf(
  scope: GradingPdfScopeRequest,
): Promise<"opened" | "disabled"> {
  try {
    const ensured = await ensureGradingPdf(scope);
    if (ensured.status === "ready" && ensured.publicUrl) {
      window.open(ensured.publicUrl, "_blank", "noopener,noreferrer");
      return "opened";
    }
    throw new Error("Server PDF was not ready");
  } catch (error) {
    if (isServerPdfDisabledError(error)) return "disabled";
    throw error;
  }
}

export { emailGradingPdf };
