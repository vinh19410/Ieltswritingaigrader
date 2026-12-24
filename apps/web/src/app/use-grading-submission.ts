import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { QuotaExceededError, submitForGrading, submitForGradingWithFile } from "./api-client";
import { trackOpenFullTest, useAppFlowStore, type EssaySubmissionPayload } from "./app-flow-store";
import { showGradingErrorToast } from "./grading-error-message";
import { submissionHref, useLateGradingAnswer } from "./use-late-grading-answer";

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
  const trackSubmission = useLateGradingAnswer();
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
    onMutate: () => ({
      ...trackSubmission(),
      isFullTestStillOpen: trackOpenFullTest(),
      task2ResultAtSubmit: useAppFlowStore.getState().task2Result,
    }),
    onSuccess: (result, variables, submitted) => {
      const { hasSignedOut, hasLeft, notifyResult, isFullTestStillOpen, task2ResultAtSubmit } = submitted;
      invalidateProgressQueries();
      if (hasSignedOut()) return;

      if (hasLeft() || (fullTestTask2Retry && !isFullTestStillOpen())) {
        queryClient.invalidateQueries({ queryKey: ["submissions"] });
        notifyResult(() => {
          // Another retry may have been graded since, and an older result must not replace it.
          const canSave = fullTestTask2Retry
            && isFullTestStillOpen()
            && useAppFlowStore.getState().task2Result === task2ResultAtSubmit;
          if (!canSave) return submissionHref(result.data.submissionId);
          setFullTestResult("task2", result.data);
          return "/full-test/results";
        });
        return;
      }

      if (fullTestTask2Retry) {
        setFullTestResult("task2", result.data);
        setQuotaInfo(result.quota);
        void navigate({ to: "/full-test/results" });
        return;
      }

      if (variables.file) {
        setRevisionContent(result.data.essay.content);
      }
      setGradingResult(result.data, isRevision);
      setQuotaInfo(result.quota);
      void navigate({ to: "/results" });
    },
    onError: (error, variables, submitted) => {
      if (submitted?.hasSignedOut()) {
        queryClient.invalidateQueries({ queryKey: ["quota"] });
        return;
      }
      if (submitted?.hasLeft() || (fullTestTask2Retry && submitted && !submitted.isFullTestStillOpen())) {
        queryClient.invalidateQueries({ queryKey: ["quota"] });
        submitted.notifyError(error);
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
