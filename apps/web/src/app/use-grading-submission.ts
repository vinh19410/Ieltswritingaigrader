import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { QuotaExceededError, submitForGrading } from "./api-client";
import { useAppFlowStore, type EssaySubmissionPayload } from "./app-flow-store";

interface UseGradingSubmissionOptions {
  isRevision?: boolean;
  fullTestTask2Retry?: boolean;
}

export function useGradingSubmission({
  isRevision = false,
  fullTestTask2Retry = false,
}: UseGradingSubmissionOptions = {}) {
  const navigate = useNavigate();
  const setGradingResult = useAppFlowStore((state) => state.setGradingResult);
  const setFullTestResult = useAppFlowStore((state) => state.setFullTestResult);
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const queryClient = useQueryClient();

  function invalidateProgressQueries() {
    queryClient.invalidateQueries({ queryKey: ["tracking", "progress"] });
    queryClient.invalidateQueries({ queryKey: ["quota"] });
  }

  const mutation = useMutation({
    mutationFn: submitForGrading,
    gcTime: 0,
    retry: false,
    onSuccess: (result) => {
      if (fullTestTask2Retry) {
        setFullTestResult("task2", result.data);
        setQuotaInfo(result.quota);
        invalidateProgressQueries();
        void navigate({ to: "/full-test/results" });
        return;
      }

      setGradingResult(result.data, isRevision);
      setQuotaInfo(result.quota);
      invalidateProgressQueries();
      void navigate({ to: "/results" });
    },
    onError: (error) => {
      if (error instanceof QuotaExceededError) {
        setQuotaInfo({
          remaining: 0,
          resetAt: error.resetAt,
          total: PRICING_TIERS.free.dailyGradingLimit,
        });
        queryClient.invalidateQueries({ queryKey: ["quota"] });
        toast.error("Đã hết lượt chấm hôm nay");
        return;
      }

      toast.error(error instanceof Error ? error.message : "Grading failed. Please try again.");
    },
  });

  const submit = (essay: EssaySubmissionPayload) => {
    mutation.mutate(essay);
  };

  return { submit, isPending: mutation.isPending };
}
