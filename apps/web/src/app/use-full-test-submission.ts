import { useCallback, useRef, useState, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ESSAY_CONTENT_MAX_LENGTH, PRICING_TIERS, type EssayType } from "@writebuddy/contracts";
import { QuotaExceededError, submitFullTestForGrading } from "./api-client";
import { trackOpenFullTest, useAppFlowStore, type EssaySubmissionPayload } from "./app-flow-store";
import type { WritingQuestion } from "./components/writing-questions";
import { isEssayTooLong } from "./essay-length";
import { GRADING_ERROR_TOAST_DURATION_MS, showGradingErrorToast } from "./grading-error-message";
import { useLateGradingAnswer } from "./use-late-grading-answer";

export interface FullTestProctorControls {
  beginTeardown: () => void;
  cancelTeardown: () => void;
}

interface UseFullTestSubmissionOptions {
  task1Question: WritingQuestion | null;
  task2Question: WritingQuestion | null;
  /** Read at submit time, so the timer and the proctor always send the latest text. */
  readEssays: () => { task1: string; task2: string };
  proctorRef: RefObject<FullTestProctorControls | null>;
}

function toEssayPayload(question: WritingQuestion, content: string): EssaySubmissionPayload {
  return {
    task: question.task,
    type: question.type as EssayType,
    question: question.prompt,
    questionId: question.id,
    content: content.trim(),
  };
}

export function useFullTestSubmission({
  task1Question,
  task2Question,
  readEssays,
  proctorRef,
}: UseFullTestSubmissionOptions) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setFullTestResult = useAppFlowStore((state) => state.setFullTestResult);
  const setFullTestSessionId = useAppFlowStore((state) => state.setFullTestSessionId);
  const setFullTestTask2Error = useAppFlowStore((state) => state.setFullTestTask2Error);
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const trackSubmission = useLateGradingAnswer();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const didSubmitRef = useRef(false);
  const readEssaysRef = useRef(readEssays);
  readEssaysRef.current = readEssays;

  const submitFullTest = useCallback(async () => {
    if (!task1Question || !task2Question || didSubmitRef.current) return;
    const essays = readEssaysRef.current();
    const task1Payload = toEssayPayload(task1Question, essays.task1);
    const task2Payload = toEssayPayload(task2Question, essays.task2);

    // Reached when the timer or the proctor submits: the API would refuse the whole test, so
    // keep the session open for the learner to shorten the essay and submit by hand.
    if (isEssayTooLong(task1Payload.content) || isEssayTooLong(task2Payload.content)) {
      proctorRef.current?.cancelTeardown();
      toast.error(t("submission:toast.essayTooLong", { limit: ESSAY_CONTENT_MAX_LENGTH }), {
        duration: GRADING_ERROR_TOAST_DURATION_MS,
      });
      return;
    }

    didSubmitRef.current = true;
    // Pause leave counting while submit is in-flight; re-arm if the request fails.
    proctorRef.current?.beginTeardown();
    setIsSubmitting(true);
    const isStillOpen = trackOpenFullTest();
    const atSubmit = useAppFlowStore.getState();
    const { hasSignedOut, hasLeft, notifyResult, notifyError } = trackSubmission();
    try {
      const { data, quota } = await submitFullTestForGrading(task1Payload, task2Payload);
      queryClient.invalidateQueries({ queryKey: ["tracking", "progress"] });
      queryClient.invalidateQueries({ queryKey: ["quota"] });
      if (hasSignedOut()) return;

      const saveResults = () => {
        setFullTestResult("task1", data.task1Result);
        if (data.status === "completed") setFullTestResult("task2", data.task2Result);
        else setFullTestTask2Error(data.task2Error);
        setFullTestSessionId(data.fullTestSessionId ?? null);
      };
      const task2Failure = data.status === "partial" ? t("fullTest.results.task2Failed") : undefined;

      if (hasLeft() || !isStillOpen()) {
        queryClient.invalidateQueries({ queryKey: ["submissions"] });
        // Save now, not on click: a missed notice must not leave the test open for another
        // submission. Saving replaces the essays and results, so not if either has changed.
        const current = useAppFlowStore.getState();
        const canSave = isStillOpen()
          && current.task1EssayContent === atSubmit.task1EssayContent
          && current.task2EssayContent === atSubmit.task2EssayContent
          && current.task1Result === atSubmit.task1Result
          && current.task2Result === atSubmit.task2Result;
        if (canSave) saveResults();
        // The results page shows the open test only, and that may be another one by then.
        notifyResult(() => (canSave && isStillOpen() ? "/full-test/results" : "/submissions"), task2Failure);
        return;
      }

      saveResults();
      if (quota) setQuotaInfo(quota);
      if (task2Failure) toast.error(task2Failure);
      // The exam is over, so Back must not lead to it.
      void navigate({ to: "/full-test/results", replace: true });
    } catch (error) {
      queryClient.invalidateQueries({ queryKey: ["quota"] });
      if (hasSignedOut()) return;
      if (hasLeft() || !isStillOpen()) {
        notifyError(error);
        return;
      }
      didSubmitRef.current = false;
      proctorRef.current?.cancelTeardown();
      if (error instanceof QuotaExceededError) {
        setQuotaInfo({ remaining: 0, resetAt: error.resetAt, total: PRICING_TIERS.free.dailyGradingLimit });
        toast.error(t("submission:toast.quotaExceeded"));
      } else {
        showGradingErrorToast(t, error, [task1Payload.content, task2Payload.content]);
      }
      setIsSubmitting(false);
    }
  }, [
    navigate,
    proctorRef,
    queryClient,
    setFullTestResult,
    setFullTestSessionId,
    setFullTestTask2Error,
    setQuotaInfo,
    t,
    task1Question,
    task2Question,
    trackSubmission,
  ]);

  return { submitFullTest, isSubmitting };
}
