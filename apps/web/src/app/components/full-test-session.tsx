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
  const { t } = useTranslation(["common", "exam"]);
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-4 py-3 md:px-6">
        <div className="min-w-0">
          <p className="text-xs leading-4.5 font-medium text-muted-foreground">{t("fullTest.badge")}</p>
          <h1 className="text-lg leading-6.5 font-bold">{activeTaskLabel}</h1>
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
            {/* Keyed so a switched task starts at the top of its own prompt. */}
            <section
              key={activeTask}
              aria-label={t("exam:session.promptLabel")}
              tabIndex={0}
              className="flex h-full flex-col gap-4 overflow-y-auto bg-card p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:p-6"
            >
              <p lang="en" className="text-base leading-7 whitespace-pre-wrap">
                {activeQuestion.prompt}
              </p>
              {activeQuestion.task === "task1" && activeQuestion.imageUrl && (
                // Charts are drawn on white, so the frame stays white in dark mode.
                <img
                  src={activeQuestion.imageUrl}
                  alt={activeQuestion.title}
                  className="max-w-full rounded-lg border bg-white object-contain p-2"
                />
              )}
            </section>
          </ResizablePanel>
          <ResizableHandle withHandle aria-label={t("exam:session.resize")} />
          <ResizablePanel defaultSize={55} minSize={30}>
            <section
              aria-label={t("exam:session.editorLabel")}
              className="flex h-full flex-col gap-3 bg-background p-4 md:p-6"
            >
              <div className="mx-auto flex min-h-0 w-full max-w-[760px] flex-1 flex-col rounded-xl border bg-card shadow-xs">
                <Textarea
                  aria-label={`${activeTaskLabel} ${t("fullTest.session.essayPlaceholder")}`}
                  lang="en"
                  className="field-sizing-fixed min-h-0 flex-1 resize-none rounded-xl border-transparent bg-transparent px-5 py-5 font-serif text-base leading-[1.85] sm:px-8 md:text-base"
                  value={activeEssay}
                  placeholder={t("fullTest.session.essayPlaceholder")}
                  readOnly={isSubmitting}
                  onChange={(event) => updateEssay(activeTask, event.target.value)}
                />
              </div>
              <div className="mx-auto flex w-full max-w-[760px] flex-wrap items-center justify-end gap-3">
                <EssayLengthNotice content={activeEssay.trim()} />
                <p className="text-sm font-semibold tabular-nums">
                  {t("customQuestion.wordCount", { count: wordCount })}
                </p>
              </div>
            </section>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      {!isSubmitting && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-card px-4 py-3 md:px-6">
          <div
            className="flex gap-2"
            role="group"
            aria-label={`${t("fullTest.setup.task1Label")} / ${t("fullTest.setup.task2Label")}`}
          >
            {(["task1", "task2"] as const).map((task) => (
              <Button
                key={task}
                type="button"
                variant={activeTask === task ? "soft" : "outline"}
                aria-pressed={activeTask === task}
                onClick={() => setActiveTask(task)}
              >
                {task === "task1" ? t("fullTest.setup.task1Label") : t("fullTest.setup.task2Label")}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p id={submitHintId} role="status" className="text-sm text-danger-soft-foreground">
              {isTooLong && t("fullTest.session.tooLongSubmitHint", {
                tasks: tooLongTasks.join(", "),
                limit: ESSAY_CONTENT_MAX_LENGTH,
              })}
            </p>
            <Button
              size="lg"
              disabled={isTooLong}
              aria-describedby={isTooLong ? submitHintId : undefined}
              onClick={submitFullTest}
            >
              <Send aria-hidden="true" />
              {t("fullTest.session.submitAll")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
