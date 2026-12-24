import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { QuotaExceededError, submitForGrading, submitForGradingWithFile } from "./api-client";
import { trackOpenFullTest, trackSignOut, useAppFlowStore, type EssaySubmissionPayload } from "./app-flow-store";
import { showGradingErrorToast } from "./grading-error-message";

interface UseGradingSubmissionOptions {
  isRevision?: boolean;
  fullTestTask2Retry?: boolean;
}

type GradingSubmissionInput =
  | { essay: EssaySubmissionPayload; file?: never }
  | { essay: Omit<EssaySubmissionPayload, "content">; file: File };

export function useGradingSubmission({
  isRevision = false,
  fullTestTask2Retry = false,
}: UseGradingSubmissionOptions = {}) {
  const { t } = useTranslation("submission");
  const navigate = useNavigate();
  const setGradingResult = useAppFlowStore((state) => state.setGradingResult);
  const setFullTestResult = useAppFlowStore((state) => state.setFullTestResult);
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const setRevisionContent = useAppFlowStore((state) => state.setRevisionContent);
  const queryClient = useQueryClient();
  // Sync guard: isPending only updates after re-render; double-click in same frame must no-op.
  const submitInFlightRef = useRef(false);

  function invalidateProgressQueries() {
    queryClient.invalidateQueries({ queryKey: ["tracking", "progress"] });
    queryClient.invalidateQueries({ queryKey: ["quota"] });
  }

  const mutation = useMutation({
    mutationFn: ({ essay, file }: GradingSubmissionInput) =>
      file ? submitForGradingWithFile(essay, file) : submitForGrading(essay),
    gcTime: 0,
    retry: false,
    onMutate: () => {
      const hasSignedOut = trackSignOut();
      const isFullTestStillOpen = trackOpenFullTest();
      return { isStillWanted: () => !hasSignedOut() && (!fullTestTask2Retry || isFullTestStillOpen()) };
    },
    onSuccess: (result, variables, { isStillWanted }) => {
      if (!isStillWanted()) {
        invalidateProgressQueries();
        return;
      }

      if (fullTestTask2Retry) {
        setFullTestResult("task2", result.data);
        setQuotaInfo(result.quota);
        invalidateProgressQueries();
        void navigate({ to: "/full-test/results" });
        return;
      }

      if (variables.file) {
        setRevisionContent(result.data.essay.content);
      }
      setGradingResult(result.data, isRevision);
      setQuotaInfo(result.quota);
      invalidateProgressQueries();
      void navigate({ to: "/results" });
    },
    onError: (error, variables, submitted) => {
      if (submitted && !submitted.isStillWanted()) {
        queryClient.invalidateQueries({ queryKey: ["quota"] });
        return;
      }

      if (error instanceof QuotaExceededError) {
        setQuotaInfo({
          remaining: 0,
          resetAt: error.resetAt,
          total: PRICING_TIERS.free.dailyGradingLimit,
        });
        queryClient.invalidateQueries({ queryKey: ["quota"] });
        toast.error(t("toast.quotaExceeded"));
        return;
      }

      showGradingErrorToast(t, error, variables.file ? [] : [variables.essay.content]);
    },
  });

  const submit = (essay: EssaySubmissionPayload) => {
    if (submitInFlightRef.current || mutation.isPending) return;
    submitInFlightRef.current = true;
    mutation.mutate(
      { essay },
      { onSettled: () => { submitInFlightRef.current = false; } },
    );
  };

  const submitFile = (essay: Omit<EssaySubmissionPayload, "content">, file: File) => {
    if (submitInFlightRef.current || mutation.isPending) return;
    submitInFlightRef.current = true;
    mutation.mutate(
      { essay, file },
      { onSettled: () => { submitInFlightRef.current = false; } },
    );
  };

  return { submit, submitFile, isPending: mutation.isPending };
}
