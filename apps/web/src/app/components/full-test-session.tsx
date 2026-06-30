import { useCallback, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Loader2, Send, StepForward } from "lucide-react";
import { toast } from "sonner";
import { PRICING_TIERS, type EssayType } from "@writebuddy/contracts";
import { QuotaExceededError, submitFullTestForGrading } from "../api-client";
import { useAppFlowStore, type EssaySubmissionPayload } from "../app-flow-store";
import { EssaySubmission } from "./EssaySubmission";
import { FullTestCountdownTimer } from "./full-test-countdown-timer";
import { getDefaultSections, type EssaySection } from "./essay-submission/structured-essay-form";
import type { WritingQuestion } from "./writing-questions";
import { Button } from "./ui/button";

const FULL_TEST_SECONDS = 60 * 60;

type SessionStep = "task1" | "task2" | "submitting";
type GradingPhase = "task1" | "task2";

function sectionsToContent(sections: EssaySection[]): string {
  return sections.map((section) => section.content.trim()).join("\n\n").trim();
}

function toEssayPayload(question: WritingQuestion, sections: EssaySection[]): EssaySubmissionPayload {
  return {
    task: question.task,
    type: question.type as EssayType,
    question: question.prompt,
    questionId: question.id,
    content: sectionsToContent(sections),
  };
}

export function FullTestSession() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const task1Question = useAppFlowStore((state) => state.task1Question);
  const task2Question = useAppFlowStore((state) => state.task2Question);
  const fullTestTimerStartedAt = useAppFlowStore((state) => state.fullTestTimerStartedAt);
  const setFullTestResult = useAppFlowStore((state) => state.setFullTestResult);
  const setFullTestTask2Error = useAppFlowStore((state) => state.setFullTestTask2Error);
  const setFullTestElapsedSeconds = useAppFlowStore((state) => state.setFullTestElapsedSeconds);
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const [step, setStep] = useState<SessionStep>("task1");
  const [gradingPhase, setGradingPhase] = useState<GradingPhase>("task1");
  const [task1Sections, setTask1Sections] = useState(() => getDefaultSections("task1"));
  const [task2Sections, setTask2Sections] = useState(() => getDefaultSections("task2"));
  const remainingSecondsRef = useRef(FULL_TEST_SECONDS);
  const didSubmitRef = useRef(false);

  const initialRemainingSeconds = useMemo(() => {
    if (!fullTestTimerStartedAt) return FULL_TEST_SECONDS;
    const elapsedSeconds = Math.floor((Date.now() - fullTestTimerStartedAt) / 1000);
    return Math.min(FULL_TEST_SECONDS, Math.max(0, FULL_TEST_SECONDS - elapsedSeconds));
  }, [fullTestTimerStartedAt]);

  const submitFullTest = useCallback(async () => {
    if (!task1Question || !task2Question || didSubmitRef.current) return;
    didSubmitRef.current = true;
    setStep("submitting");

    try {
      setGradingPhase("task1");
      const fullTestResponse = await submitFullTestForGrading(
        toEssayPayload(task1Question, task1Sections),
        toEssayPayload(task2Question, task2Sections),
      );
      setFullTestResult("task1", fullTestResponse.data.task1Result);
      if (fullTestResponse.quota) setQuotaInfo(fullTestResponse.quota);

      setGradingPhase("task2");
      if (fullTestResponse.data.status === "completed") {
        setFullTestResult("task2", fullTestResponse.data.task2Result);
      } else {
        setFullTestTask2Error(fullTestResponse.data.task2Error);
        toast.error(fullTestResponse.data.task2Error);
      }

      queryClient.invalidateQueries({ queryKey: ["tracking", "progress"] });
      queryClient.invalidateQueries({ queryKey: ["quota"] });
      void navigate({ to: "/full-test/results" });
    } catch (error) {
      didSubmitRef.current = false;
      queryClient.invalidateQueries({ queryKey: ["quota"] });

      if (error instanceof QuotaExceededError) {
        setQuotaInfo({ remaining: 0, resetAt: error.resetAt, total: PRICING_TIERS.free.dailyGradingLimit });
        toast.error(error.message);
      } else {
        toast.error(error instanceof Error ? error.message : t("status.error"));
      }

      setStep(gradingPhase);
    }
  }, [
    gradingPhase,
    navigate,
    queryClient,
    setFullTestResult,
    setFullTestTask2Error,
    setQuotaInfo,
    t,
    task1Question,
    task1Sections,
    task2Question,
    task2Sections,
  ]);

  const handleTick = useCallback((remainingSeconds: number) => {
    remainingSecondsRef.current = remainingSeconds;
  }, []);

  const handleNextTask = () => {
    setFullTestElapsedSeconds(FULL_TEST_SECONDS - remainingSecondsRef.current);
    setStep("task2");
  };

  const handleBackToTask1 = () => {
    setStep("task1");
  };

  if (!task1Question || !task2Question) return null;

  const activeQuestion = step === "task1" ? task1Question : task2Question;
  const activeSections = step === "task1" ? task1Sections : task2Sections;
  const setActiveSections = step === "task1" ? setTask1Sections : setTask2Sections;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{t("fullTest.badge")}</p>
          <h1 className="text-xl font-semibold">
            {step === "task1" ? t("fullTest.setup.task1Label") : t("fullTest.setup.task2Label")}
          </h1>
        </div>
        <FullTestCountdownTimer
          totalSeconds={FULL_TEST_SECONDS}
          initialSeconds={initialRemainingSeconds}
          onTick={handleTick}
          onTimeUp={submitFullTest}
        />
      </div>

      <div className="relative min-h-0 flex-1">
        {step === "submitting" && (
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

        {step !== "submitting" && (
          <EssaySubmission
            key={step}
            selectedQuestion={activeQuestion}
            initialSections={activeSections}
            onSectionsChange={setActiveSections}
            onSubmit={() => undefined}
            hideSubmitButton
            hideWritingTimer
            enableSampleMode={false}
            editorClassName="h-full min-h-0"
          />
        )}
      </div>

      {step !== "submitting" && (
        <div className="flex flex-wrap justify-end gap-3 border-t px-4 py-3">
          {step === "task1" ? (
            <Button className="gap-2" size="lg" onClick={handleNextTask}>
              {t("fullTest.session.nextTask")}
              <StepForward className="size-4" />
            </Button>
          ) : (
            <>
              <Button variant="outline" className="gap-2" size="lg" onClick={handleBackToTask1}>
                <ArrowLeft className="size-4" />
                {t("fullTest.session.backTask1")}
              </Button>
              <Button className="gap-2" size="lg" onClick={submitFullTest}>
                <Send className="size-4" />
                {t("fullTest.session.submitAll")}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
