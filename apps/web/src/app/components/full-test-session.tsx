import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Send } from "lucide-react";
import { ESSAY_CONTENT_MAX_LENGTH } from "@writebuddy/contracts";
import { useAppFlowStore } from "../app-flow-store";
import { isEssayTooLong } from "../essay-length";
import { useOpenEditor } from "../open-draft";
import { useFullTestSubmission, type FullTestProctorControls } from "../use-full-test-submission";
import { EssayLengthNotice } from "./essay-length-notice";
import { GradingInProgressOverlay } from "./grading-in-progress-overlay";
import { FullTestCountdownTimer } from "./full-test-countdown-timer";
import { FullTestProctorWarningDialog } from "./full-test-proctor-warning-dialog";
import { useExamProctor } from "../hooks/use-exam-proctor";
import { useMediaQuery } from "../hooks/use-media-query";
import { useWaitTelemetry } from "../hooks/use-wait-telemetry";
import type { WritingQuestion } from "./writing-questions";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./ui/resizable";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";

const FULL_TEST_SECONDS = 60 * 60;

type ActiveTask = "task1" | "task2";

function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => word.length > 0).length;
}

export function FullTestSession() {
  const { t } = useTranslation("common");
  const submitHintId = useId();
  const task1Question = useAppFlowStore((state) => state.task1Question);
  const task2Question = useAppFlowStore((state) => state.task2Question);
  const fullTestTimerStartedAt = useAppFlowStore((state) => state.fullTestTimerStartedAt);
  const storedTask1Essay = useAppFlowStore((state) => state.task1EssayContent);
  const storedTask2Essay = useAppFlowStore((state) => state.task2EssayContent);
  const fullTestViolationCount = useAppFlowStore((state) => state.fullTestViolationCount);
  const setFullTestLiveEssay = useAppFlowStore((state) => state.setFullTestLiveEssay);
  const setFullTestViolationCount = useAppFlowStore((state) => state.setFullTestViolationCount);
  const [activeTask, setActiveTask] = useState<ActiveTask>("task1");
  const [task1Essay, setTask1Essay] = useState(() => storedTask1Essay ?? "");
  const [task2Essay, setTask2Essay] = useState(() => storedTask2Essay ?? "");
  const isLg = useMediaQuery("(min-width: 1024px)");

  const initialRemainingSeconds = (() => {
    if (!fullTestTimerStartedAt) return FULL_TEST_SECONDS;
    const elapsedSeconds = Math.floor((Date.now() - fullTestTimerStartedAt) / 1000);
    return Math.min(FULL_TEST_SECONDS, Math.max(0, FULL_TEST_SECONDS - elapsedSeconds));
  })();

  const proctorRef = useRef<FullTestProctorControls | null>(null);
  const { submitFullTest, isSubmitting } = useFullTestSubmission({
    task1Question,
    task2Question,
    readEssays: () => ({ task1: task1Essay, task2: task2Essay }),
    proctorRef,
  });
  useWaitTelemetry("full-test", isSubmitting);

  const sentTask1 = task1Essay.trim();
  const sentTask2 = task2Essay.trim();
  useOpenEditor([sentTask1, sentTask2]);
  const tooLongTasks = [
    ...(isEssayTooLong(sentTask1) ? [t("fullTest.setup.task1Label")] : []),
    ...(isEssayTooLong(sentTask2) ? [t("fullTest.setup.task2Label")] : []),
  ];
  const isTooLong = tooLongTasks.length > 0;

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
        {isSubmitting && <GradingInProgressOverlay />}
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
                  value={activeEssay}
                  placeholder={t("fullTest.session.essayPlaceholder")}
                  readOnly={isSubmitting}
                  onChange={(event) => updateEssay(activeTask, event.target.value)}
                />
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <EssayLengthNotice content={activeEssay.trim()} />
                  <p className="text-xs text-muted-foreground">
                    {t("customQuestion.wordCount", { count: wordCount })}
                  </p>
                </div>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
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
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p id={submitHintId} role="status" className="text-sm text-muted-foreground">
              {isTooLong && t("fullTest.session.tooLongSubmitHint", {
                tasks: tooLongTasks.join(", "),
                limit: ESSAY_CONTENT_MAX_LENGTH,
              })}
            </p>
            <Button
              className="gap-2"
              size="lg"
              disabled={isTooLong}
              aria-describedby={isTooLong ? submitHintId : undefined}
              onClick={submitFullTest}
            >
              <Send className="size-4" />
              {t("fullTest.session.submitAll")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
