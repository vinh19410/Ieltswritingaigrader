import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, Loader2, MonitorSmartphone, Play, Shuffle } from "lucide-react";
import { fetchWritingQuestions } from "../api-client";
import { quotaQueryOptions } from "../server-state-query-options";
import {
  FALLBACK_TASK1_QUESTIONS,
  FALLBACK_TASK2_QUESTIONS,
  type WritingQuestion,
} from "./writing-questions";
import {
  ExamRules,
  SelectedQuestionPreview,
  SetupShell,
  pickRandomQuestion,
} from "./full-test-setup-parts";
import { requestExamFullscreen } from "../hooks/use-exam-proctor";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { formatQuotaReset } from "../quota-reset-format";
import { useProductDeviceState } from "./product-device-guard";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

type SetupStep = "mode" | "confirm";

interface FullTestSetupProps {
  onStart: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
}

export function FullTestSetup({ onStart }: FullTestSetupProps) {
  const { t, i18n } = useTranslation(["common", "questions"]);
  const deviceState = useProductDeviceState();
  const [step, setStep] = useState<SetupStep>("mode");
  const [selectedTask1, setSelectedTask1] = useState<WritingQuestion | null>(null);
  const [selectedTask2, setSelectedTask2] = useState<WritingQuestion | null>(null);
  const [isRandomLoading, setIsRandomLoading] = useState(false);
  const [randomError, setRandomError] = useState<string | null>(null);
  const paywallDisabled = usePaywallDisabled();
  const hasActiveSubscription = useHasActiveSubscription();
  const isLimited = !paywallDisabled && !hasActiveSubscription;
  const quotaQuery = useQuery({ ...quotaQueryOptions(), enabled: !paywallDisabled, staleTime: 0 });

  const handleGenerateRandomPair = async () => {
    setIsRandomLoading(true);
    setRandomError(null);
    try {
      const [task1Response, task2Response] = await Promise.allSettled([
        fetchWritingQuestions({ task: "task1", limit: 20 }),
        fetchWritingQuestions({ task: "task2", limit: 20 }),
      ]);
      const task1Items = task1Response.status === "fulfilled" ? task1Response.value.items : [];
      const task2Items = task2Response.status === "fulfilled" ? task2Response.value.items : [];
      const task1 = pickRandomQuestion(task1Items, FALLBACK_TASK1_QUESTIONS);
      const task2 = pickRandomQuestion(task2Items, FALLBACK_TASK2_QUESTIONS);
      if (!task1 || !task2) throw new Error(t("fullTest.setup.randomFailed"));
      setSelectedTask1(task1);
      setSelectedTask2(task2);
      setStep("confirm");
    } catch (error) {
      setRandomError(error instanceof Error ? error.message : t("fullTest.setup.randomFailed"));
    } finally {
      setIsRandomLoading(false);
    }
  };

  if (deviceState !== "supported") {
    return (
      <SetupShell>
        <Alert variant="info">
          <MonitorSmartphone aria-hidden="true" />
          <AlertDescription>{t("questions:openOnLargerScreen")}</AlertDescription>
        </Alert>
      </SetupShell>
    );
  }

  // First load only: a refetch after an error is pending again and must not hide the chosen pair.
  if (!paywallDisabled && !quotaQuery.isFetched) {
    return (
      <SetupShell>
        <div role="status" aria-busy="true">
          <span className="sr-only">{t("questions:fullTest.loading")}</span>
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
      </SetupShell>
    );
  }

  if (!paywallDisabled && quotaQuery.data && quotaQuery.data.remaining < 2) {
    const { time, date } = formatQuotaReset(quotaQuery.data.resetAt, i18n.language);
    return (
      <SetupShell>
        <Alert variant="warning">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>
            {t("fullTest.setup.quotaWarning")}{" "}
            {t("questions:stats.gradings.resets", { when: `${time} ${date}`.trim() })}.
          </AlertDescription>
        </Alert>
      </SetupShell>
    );
  }

  const errorAlert = randomError ? (
    <Alert variant="destructive">
      <AlertCircle aria-hidden="true" />
      <AlertDescription>{randomError}</AlertDescription>
    </Alert>
  ) : null;

  if (step === "confirm" && selectedTask1 && selectedTask2) {
    return (
      <SetupShell>
        <h3 className="text-base font-semibold">{t("fullTest.setup.confirmTitle")}</h3>
        {errorAlert}
        <div className="grid gap-4 md:grid-cols-2">
          <SelectedQuestionPreview label={t("fullTest.setup.task1Label")} question={selectedTask1} />
          <SelectedQuestionPreview label={t("fullTest.setup.task2Label")} question={selectedTask2} />
        </div>
        <ExamRules showGradingCost={isLimited} />
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setStep("mode")}>{t("actions.back")}</Button>
          <Button
            variant="outline"
            onClick={handleGenerateRandomPair}
            disabled={isRandomLoading}
            aria-busy={isRandomLoading}
          >
            {isRandomLoading
              ? <Loader2 className="animate-spin" aria-hidden="true" />
              : <Shuffle aria-hidden="true" />}
            {t("fullTest.setup.randomizeAgain")}
          </Button>
          <Button
            disabled={isRandomLoading}
            onClick={() => {
              void requestExamFullscreen().finally(() => {
                onStart(selectedTask1, selectedTask2);
              });
            }}
          >
            <Play aria-hidden="true" />
            {t("fullTest.setup.startCta")}
          </Button>
        </div>
      </SetupShell>
    );
  }

  return (
    <SetupShell>
      {errorAlert}
      <div className="flex flex-col items-start gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h3 className="text-base font-semibold">{t("fullTest.setup.title")}</h3>
          <p className="text-sm leading-5.5 text-muted-foreground">{t("fullTest.setup.randomDesc")}</p>
        </div>
        <Button onClick={handleGenerateRandomPair} disabled={isRandomLoading} aria-busy={isRandomLoading}>
          {isRandomLoading
            ? <Loader2 className="animate-spin" aria-hidden="true" />
            : <Shuffle aria-hidden="true" />}
          {t("fullTest.setup.startCta")}
        </Button>
      </div>
      <ExamRules showGradingCost={isLimited} />
    </SetupShell>
  );
}
