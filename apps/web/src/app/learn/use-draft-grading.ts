import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getLearnTaskDrafts,
  type LearnModuleState,
  type LearnTaskId,
  type SubmitLearnDraftRequest,
} from "@writebuddy/contracts";
import { useAppFlowStore } from "../app-flow-store";
import { GradingRequestError, QuotaExceededError } from "../grading-job-poller";
import { learnModuleQueryOptions, submitLearnDraft } from "./learn-api";

/** `failed` means the grading was given back; `unknown` that the answer never reached this page. */
export type DraftGradingProblem = "failed" | "unknown" | "quota" | null;

/** Sends a draft to be graded and follows it, even when another tab or an earlier visit sent it. */
export function useDraftGrading(taskId: LearnTaskId, module: LearnModuleState, userId: string) {
  const queryClient = useQueryClient();
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const [problem, setProblem] = useState<DraftGradingProblem>(null);
  const [resetAt, setResetAt] = useState<string | null>(null);
  const { queryKey } = learnModuleQueryOptions(userId);
  const isGradingElsewhere = module.gradingDraft?.taskId === taskId;
  const draftCount = getLearnTaskDrafts(module, taskId).length;

  const { mutate, isPending } = useMutation({
    mutationFn: (request: SubmitLearnDraftRequest) => submitLearnDraft(taskId, request),
    onMutate: () => setProblem(null),
    onSuccess: ({ draft, quota }) => {
      if (quota) setQuotaInfo(quota);
      void queryClient.invalidateQueries({ queryKey: ["quota"] });
      if (!draft) return queryClient.invalidateQueries({ queryKey });
      queryClient.setQueryData(queryKey, (state) =>
        state && {
          ...state,
          gradingDraft: null,
          drafts: [...state.drafts.filter((other) => other.taskId !== taskId || other.draftNo !== draft.draftNo), draft],
        });
      // A graded draft also settles things only the API knows, such as whether a reminder still stands.
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: ["quota"] });
      if (error instanceof QuotaExceededError) {
        setQuotaInfo({ remaining: 0, resetAt: error.resetAt, total: error.total });
        setResetAt(error.resetAt);
        setProblem("quota");
        return;
      }
      setProblem(error instanceof GradingRequestError ? "failed" : "unknown");
      // The draft may have been graded all the same, or its number taken by another tab.
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const watched = useRef({ isGradingElsewhere, draftCount });
  useEffect(() => {
    const before = watched.current;
    watched.current = { isGradingElsewhere, draftCount };
    if (draftCount > before.draftCount) setProblem(null);
    else if (before.isGradingElsewhere && !isGradingElsewhere) setProblem((current) => current ?? "failed");
  }, [draftCount, isGradingElsewhere]);

  return {
    submit: mutate,
    isGrading: isPending || isGradingElsewhere,
    problem,
    resetAt,
    dismissProblem: () => setProblem(null),
  };
}
