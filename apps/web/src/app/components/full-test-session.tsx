import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { PRICING_TIERS, type EssayType } from "@writebuddy/contracts";
import { QuotaExceededError, submitFullTestForGrading } from "../api-client";
import { useAppFlowStore, type EssaySubmissionPayload } from "../app-flow-store";
import { FullTestCountdownTimer } from "./full-test-countdown-timer";
import { FullTestProctorWarningDialog } from "./full-test-proctor-warning-dialog";
import { useExamProctor } from "../hooks/use-exam-proctor";
import { useMediaQuery } from "../hooks/use-media-query";
import type { WritingQuestion } from "./writing-questions";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./ui/resizable";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";

const FULL_TEST_SECONDS = 60 * 60;

type ActiveTask = "task1" | "task2";

function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => word.length > 0).length;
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

export function FullTestSession() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const task1Question = useAppFlowStore((state) => state.task1Question);
  const task2Question = useAppFlowStore((state) => state.task2Question);
  const fullTestTimerStartedAt = useAppFlowStore((state) => state.fullTestTimerStartedAt);
  const storedTask1Essay = useAppFlowStore((state) => state.task1EssayContent);
  const storedTask2Essay = useAppFlowStore((state) => state.task2EssayContent);
  const fullTestViolationCount = useAppFlowStore((state) => state.fullTestViolationCount);
  const setFullTestResult = useAppFlowStore((state) => state.setFullTestResult);
  const setFullTestSessionId = useAppFlowStore((state) => state.setFullTestSessionId);
  const setFullTestTask2Error = useAppFlowStore((state) => state.setFullTestTask2Error);
  const setFullTestLiveEssay = useAppFlowStore((state) => state.setFullTestLiveEssay);
  const setFullTestViolationCount = useAppFlowStore((state) => state.setFullTestViolationCount);
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const [activeTask, setActiveTask] = useState<ActiveTask>("task1");
  const [task1Essay, setTask1Essay] = useState(() => storedTask1Essay ?? "");
  const [task2Essay, setTask2Essay] = useState(() => storedTask2Essay ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const didSubmitRef = useRef(false);
  const isLg = useMediaQuery("(min-width: 1024px)");

  const initialRemainingSeconds = (() => {
    if (!fullTestTimerStartedAt) return FULL_TEST_SECONDS;
    const elapsedSeconds = Math.floor((Date.now() - fullTestTimerStartedAt) / 1000);
    return Math.min(FULL_TEST_SECONDS, Math.max(0, FULL_TEST_SECONDS - elapsedSeconds));
  })();

  const task1EssayRef = useRef(task1Essay);
  const task2EssayRef = useRef(task2Essay);
  task1EssayRef.current = task1Essay;
  task2EssayRef.current = task2Essay;

  const proctorRef = useRef<{
    beginTeardown: () => void;
    cancelTeardown: () => void;
  } | null>(null);

  const submitFullTest = useCallback(async () => {
    if (!task1Question || !task2Question || didSubmitRef.current) return;
    didSubmitRef.current = true;
    // Pause leave counting while submit is in-flight; re-arm if the request fails.
    proctorRef.current?.beginTeardown();
    setIsSubmitting(true);
    try {
      const fullTestResponse = await submitFullTestForGrading(
        toEssayPayload(task1Question, task1EssayRef.current),
        toEssayPayload(task2Question, task2EssayRef.current),
      );
      setFullTestResult("task1", fullTestResponse.data.task1Result);
      if (fullTestResponse.quota) setQuotaInfo(fullTestResponse.quota);
      if (fullTestResponse.data.status === "completed") {
        setFullTestResult("task2", fullTestResponse.data.task2Result);
      } else {
        setFullTestTask2Error(fullTestResponse.data.task2Error);
        toast.error(fullTestResponse.data.task2Error);
      }
      setFullTestSessionId(fullTestResponse.data.fullTestSessionId ?? null);
      queryClient.invalidateQueries({ queryKey: ["tracking", "progress"] });
      queryClient.invalidateQueries({ queryKey: ["quota"] });
      void navigate({ to: "/full-test/results" });
    } catch (error) {
      didSubmitRef.current = false;
      proctorRef.current?.cancelTeardown();
      queryClient.invalidateQueries({ queryKey: ["quota"] });
      if (error instanceof QuotaExceededError) {
        setQuotaInfo({ remaining: 0, resetAt: error.resetAt, total: PRICING_TIERS.free.dailyGradingLimit });
        toast.error(error.message);
      } else {
        toast.error(error instanceof Error ? error.message : t("status.error"));
      }
      setIsSubmitting(false);
    }
  }, [
    navigate,
    queryClient,
    setFullTestResult,
    setFullTestSessionId,
    setFullTestTask2Error,
    setQuotaInfo,
    t,
    task1Question,
    task2Question,
  ]);

  const proctor = useExamProctor({
    enabled: Boolean(task1Question && task2Question),
    sessionKey: fullTestTimerStartedAt ? String(fullTestTimerStartedAt) : null,
    initialViolationCount: fullTestViolationCount,
    onViolationCountChange: setFullTestViolationCount,
    onForceSubmit: () => {
      void submitFullTest();
    },
  });
  proctorRef.current = proctor;

  if (!task1Question || !task2Question) return null;

  const activeQuestion = activeTask === "task1" ? task1Question : task2Question;
  const activeEssay = activeTask === "task1" ? task1Essay : task2Essay;
  const activeTaskLabel = activeTask === "task1" ? t("fullTest.setup.task1Label") : t("fullTest.setup.task2Label");
  const wordCount = countWords(activeEssay);

  const updateEssay = (task: ActiveTask, value: string) => {
    if (task === "task1") {
      setTask1Essay(value);
      setFullTestLiveEssay("task1", value);
    } else {
      setTask2Essay(value);
      setFullTestLiveEssay("task2", value);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FullTestProctorWarningDialog
        open={proctor.showWarning}
        remainingWarnings={proctor.remainingWarnings}
        onReturnToExam={proctor.acknowledgeWarning}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{t("fullTest.badge")}</p>
          <h1 className="text-xl font-semibold">{activeTaskLabel}</h1>
        </div>
        <FullTestCountdownTimer
          totalSeconds={FULL_TEST_SECONDS}
          initialSeconds={initialRemainingSeconds}
          onTimeUp={submitFullTest}
        />
      </div>
      <div className="relative min-h-0 flex-1">
        {isSubmitting && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
            <div aria-live="polite" role="status" className="flex max-w-sm flex-col items-center gap-2 rounded-lg border bg-card px-6 py-5 text-center shadow-lg">
              <Loader2 className="size-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-muted-foreground">
                {t("fullTest.session.gradingFullTest")}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("fullTest.session.gradingFullTestHint")}
              </p>
            </div>
          </div>
        )}
        {!isSubmitting && (
          <ResizablePanelGroup direction={isLg ? "horizontal" : "vertical"} className="min-h-0 flex-1">
            <ResizablePanel defaultSize={45} minSize={25}>
              <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 md:p-6">
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{activeQuestion.prompt}</p>
                {activeQuestion.task === "task1" && activeQuestion.imageUrl && (
                  <img
                    src={activeQuestion.imageUrl}
                    alt={activeQuestion.title}
                    className="max-w-full rounded-md border object-contain"
                  />
                )}
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={55} minSize={30}>
              <div className="flex h-full flex-col gap-2 p-4 md:p-6">
                <Textarea
                  aria-label={`${activeTaskLabel} ${t("fullTest.session.essayPlaceholder")}`}
                  className="field-sizing-fixed min-h-0 flex-1 resize-none leading-relaxed"
                  placeholder={t("fullTest.session.essayPlaceholder")}
                  value={activeEssay}
                  onChange={(event) => updateEssay(activeTask, event.target.value)}
                />
                <p className="text-right text-xs text-muted-foreground">
                  {t("customQuestion.wordCount", { count: wordCount })}
                </p>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>
      {!isSubmitting && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <div className="flex gap-2" role="group" aria-label={`${t("fullTest.setup.task1Label")} / ${t("fullTest.setup.task2Label")}`}>
            {(["task1", "task2"] as const).map((task) => (
              <Button
                key={task}
                type="button"
                variant={activeTask === task ? "default" : "outline"}
                aria-pressed={activeTask === task}
                onClick={() => setActiveTask(task)}
              >
                {task === "task1" ? t("fullTest.setup.task1Label") : t("fullTest.setup.task2Label")}
              </Button>
            ))}
          </div>
          <Button className="gap-2" size="lg" onClick={submitFullTest}>
            <Send className="size-4" />
            {t("fullTest.session.submitAll")}
          </Button>
        </div>
      )}
    </div>
  );
}
