import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { QuotaExceededError } from "./api-client";
import { trackSignOut } from "./app-flow-store";
import { getGradingErrorMessageKey, GRADING_ERROR_TOAST_DURATION_MS } from "./grading-error-message";
import { hasUnsavedDraft } from "./open-draft";

/** The learner is busy with something else, so give them time to finish the sentence. */
const LATE_RESULT_TOAST_DURATION_MS = 20_000;

/**
 * Grading takes minutes, and the learner may have moved on to another essay by the
 * time the answer comes. Call the returned function when submitting: it says later
 * whether they left, and tells them about the answer without touching their work.
 */
export function useLateGradingAnswer() {
  const { t } = useTranslation("submission");
  const router = useRouter();
  const isPageGoneRef = useRef(false);

  useEffect(() => {
    isPageGoneRef.current = false;
    return () => {
      isPageGoneRef.current = true;
    };
  }, []);

  return useCallback(() => {
    const submittedFrom = router.state.location.pathname;
    const hasSignedOut = trackSignOut();

    const open = (href: string) => {
      // The Full Test saves its draft, and a new tab would count as leaving the exam.
      const isInFullTest = router.state.location.pathname === "/full-test";
      if (hasUnsavedDraft() && !isInFullTest) window.open(href, "_blank", "noopener");
      else void router.navigate({ href });
    };

    return {
      hasSignedOut,
      /** The address changes first; the page itself stays until the next one has loaded. */
      hasLeft: () => isPageGoneRef.current || router.state.location.pathname !== submittedFrom,
      /** `prepareHref` runs only when the learner asks for the result. */
      notifyResult: (prepareHref: () => string, description?: string) => {
        toast.success(t("toast.lateResult"), {
          description,
          duration: LATE_RESULT_TOAST_DURATION_MS,
          action: {
            label: t("toast.openLateResult"),
            onClick: () => {
              if (!hasSignedOut()) open(prepareHref());
            },
          },
        });
      },
      notifyError: (error: unknown) => {
        const key = error instanceof QuotaExceededError
          ? "submission:toast.quotaExceeded"
          : getGradingErrorMessageKey(error, false);
        if (!key) return;
        console.error("[grading] submission failed after the learner left", error);
        toast.error(t("toast.lateError"), { description: t(key), duration: GRADING_ERROR_TOAST_DURATION_MS });
      },
    };
  }, [router, t]);
}

export function submissionHref(submissionId: string | undefined): string {
  return submissionId ? `/submissions/${encodeURIComponent(submissionId)}` : "/submissions";
}
