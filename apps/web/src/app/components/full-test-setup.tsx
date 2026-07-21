import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, Loader2, Play } from "lucide-react";
import { fetchWritingQuestions } from "../api-client";
import { quotaQueryOptions } from "../server-state-query-options";
import {
  FALLBACK_TASK1_QUESTIONS,
  FALLBACK_TASK2_QUESTIONS,
  type WritingQuestion,
} from "./writing-questions";
import {
  ModeCard,
  SelectedQuestionPreview,
  SetupShell,
  pickRandomQuestion,
} from "./full-test-setup-parts";
import { requestExamFullscreen } from "../hooks/use-exam-proctor";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";

type SetupStep = "mode" | "confirm";

interface FullTestSetupProps {
  onStart: (task1Question: WritingQuestion, task2Question: WritingQuestion) => void;
}

export function FullTestSetup({ onStart }: FullTestSetupProps) {
  const { t } = useTranslation("common");
  const [step, setStep] = useState<SetupStep>("mode");
  const [selectedTask1, setSelectedTask1] = useState<WritingQuestion | null>(null);
  const [selectedTask2, setSelectedTask2] = useState<WritingQuestion | null>(null);
  const [isRandomLoading, setIsRandomLoading] = useState(false);
  const [randomError, setRandomError] = useState<string | null>(null);
  const paywallDisabled = usePaywallDisabled();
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

  if (quotaQuery.isPending) {
    return <SetupShell><Loader2 className="size-6 animate-spin text-primary" /></SetupShell>;
  }

  if (!paywallDisabled && quotaQuery.data && quotaQuery.data.remaining < 2) {
    return (
      <SetupShell>
        <Alert>
          <AlertCircle className="size-4" />
          <AlertDescription>{t("fullTest.setup.quotaWarning")}</AlertDescription>
        </Alert>
      </SetupShell>
    );
  }

  if (step === "confirm" && selectedTask1 && selectedTask2) {
    return (
      <SetupShell title={t("fullTest.setup.confirmTitle")}>
        {randomError && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription>{randomError}</AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <SelectedQuestionPreview label={t("fullTest.setup.task1Label")} question={selectedTask1} />
          <SelectedQuestionPreview label={t("fullTest.setup.task2Label")} question={selectedTask2} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setStep("mode")}>{t("actions.back")}</Button>
          <Button
            variant="outline"
            className="gap-2"
            onClick={handleGenerateRandomPair}
            disabled={isRandomLoading}
          >
            {isRandomLoading ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            {t("fullTest.setup.randomizeAgain")}
          </Button>
          <Button
            className="gap-2"
            onClick={() => {
              void requestExamFullscreen().finally(() => {
                onStart(selectedTask1, selectedTask2);
              });
            }}
          >
            <Play className="size-4" />
            {t("fullTest.setup.startCta")}
          </Button>
        </div>
      </SetupShell>
    );
  }

  return (
    <SetupShell title={t("fullTest.setup.title")} description={t("fullTest.badge")}>
      {randomError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription>{randomError}</AlertDescription>
        </Alert>
      )}
      <div className="max-w-xl">
        <ModeCard
          icon={isRandomLoading ? Loader2 : Play}
          title={t("fullTest.setup.startCta")}
          description={t("fullTest.setup.randomDesc")}
          onClick={handleGenerateRandomPair}
          disabled={isRandomLoading}
          spinning={isRandomLoading}
        />
      </div>
    </SetupShell>
  );
}
