import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { GradingEmailError } from "../api-client";
import { shouldAutoSendGradingEmail } from "./grading-auto-email-visibility";
import { renderGradingPdfToUint8Array } from "./grading-result-pdf-export";
import {
  buildGradingPdfUiLabels,
  buildTranslatedGradingPdfDocument,
  type BuildGradingPdfExportArgs,
} from "./grading-result-pdf-export-translations";
import {
  buildGradingPdfScope,
  emailGradingPdf,
  tryEmailServerGradingReport,
} from "./grading-server-pdf-client";

type TranslateFn = (key: string) => string;

// Module-level (not per-mount) so a remounted component (e.g. React Strict Mode, route
// re-render) never re-triggers a duplicate send for a submission already attempted this session.
// The server enforces the real guarantee (idempotent on {userId, submissionId}); this is a
// best-effort client-side guard to avoid an obviously wasted PDF render + request.
const attemptedSubmissionIds = new Set<string>();

interface UseGradingResultAutoEmailInput {
  /** True only when the user opted in AND this render is an owner-facing, non-read-only view. */
  enabled: boolean;
  submissionId: string | undefined;
  fullTestSessionId?: string | null;
  mode?: "single" | "full-test";
  /** True once there is a complete document to send (e.g. Full Test settled on both tasks). */
  readyToSend: boolean;
  overallBand: number | undefined;
  documentArgs: BuildGradingPdfExportArgs | null;
  t: TranslateFn;
}

function resolveAutoEmailErrorMessageKey(error: unknown): string {
  if (error instanceof GradingEmailError) {
    if (error.status === 422) return "grading.emailPdf.errorNoVerifiedEmail";
    if (error.status === 429) return "grading.emailPdf.errorRateLimited";
    if (error.status === 502) return "grading.emailPdf.errorSendFailed";
  }
  return "grading.emailPdf.error";
}

/** Sends the grading report PDF once per submission when the user has opted in. Never throws — always soft-fails via toast so grading UX is unaffected. */
export function useGradingResultAutoEmail(input: UseGradingResultAutoEmailInput): void {
  const latestRef = useRef(input);
  latestRef.current = input;
  const sendingRef = useRef(false);

  useEffect(() => {
    const submissionId = input.submissionId;
    if (sendingRef.current) return;
    if (
      !shouldAutoSendGradingEmail({
        emailGradingPdfEnabled: input.enabled,
        submissionId,
        readyToSend: input.readyToSend,
        alreadyAttempted: submissionId ? attemptedSubmissionIds.has(submissionId) : true,
      })
    ) {
      return;
    }
    // submissionId is defined here: shouldAutoSendGradingEmail requires it truthy to return true.
    const confirmedSubmissionId = submissionId as string;
    const { documentArgs } = latestRef.current;
    if (!documentArgs) return;

    attemptedSubmissionIds.add(confirmedSubmissionId);
    sendingRef.current = true;

    void (async () => {
      try {
        const { t, overallBand, mode, fullTestSessionId } = latestRef.current;
        const scope = buildGradingPdfScope({
          mode: mode ?? documentArgs.mode,
          submissionId: confirmedSubmissionId,
          fullTestSessionId,
        });
        if (scope) {
          const serverResult = await tryEmailServerGradingReport(scope);
          if (serverResult === "sent") {
            toast.success(t("grading.emailPdf.success"));
            return;
          }
        }

        const documentModel = buildTranslatedGradingPdfDocument(t, documentArgs);
        const { bytes, filename } = await renderGradingPdfToUint8Array(documentModel, buildGradingPdfUiLabels(t));
        await emailGradingPdf(confirmedSubmissionId, bytes, filename, {
          mode: documentArgs.mode,
          overallBand,
        });
        toast.success(t("grading.emailPdf.success"));
      } catch (error) {
        console.error(error);
        toast.error(latestRef.current.t(resolveAutoEmailErrorMessageKey(error)));
      } finally {
        sendingRef.current = false;
      }
    })();
    // Re-run only when the coarse readiness signals change; latestRef supplies fresh
    // documentArgs/overallBand/t at call time without re-triggering on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input.enabled, input.submissionId, input.readyToSend]);
}
