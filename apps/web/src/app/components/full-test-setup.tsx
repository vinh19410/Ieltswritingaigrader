import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowLeft, Loader2, MousePointerClick, Play, Shuffle } from "lucide-react";
import { fetchWritingQuestions } from "../api-client";
import { quotaQueryOptions } from "../server-state-query-options";
import {
  FALLBACK_TASK1_QUESTIONS,
  FALLBACK_TASK2_QUESTIONS,
  type WritingQuestion,
} from "./writing-questions";
import {
  ModeCard,
  QuestionPicker,
  SelectedQuestionPreview,
  SetupShell,
  pickRandomQuestion,
} from "./full-test-setup-parts";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";

type SetupStep = "mode" | "pick-task1" | "pick-task2" | "confirm";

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
  const quotaQuery = useQuery({ ...quotaQueryOptions(), staleTime: 0 });
  const paywallDisabled = usePaywallDisabled();

  const handleRandom = async () => {
    setIsRandomLoading(true);
    setRandomError(null);
    try {
      const [task1Response, task2Response] = await Promise.all([
        fetchWritingQuestions({ task: "task1", limit: 20 }),
        fetchWritingQuestions({ task: "task2", limit: 20 }),
      ]);
      const task1 = pickRandomQuestion(task1Response.items, FALLBACK_TASK1_QUESTIONS);
      const task2 = pickRandomQuestion(task2Response.items, FALLBACK_TASK2_QUESTIONS);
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

  if (step === "pick-task1") {
    return (
      <SetupShell title={t("fullTest.setup.pickTask1")}>
        <Button variant="ghost" className="w-fit gap-2" onClick={() => setStep("mode")}>
          <ArrowLeft className="size-4" />
          {t("actions.back")}
        </Button>
        <QuestionPicker
          task="task1"
          onSelect={(question) => {
            setSelectedTask1(question);
            setStep("pick-task2");
          }}
        />
      </SetupShell>
    );
  }

  if (step === "pick-task2") {
    return (
      <SetupShell title={t("fullTest.setup.pickTask2")}>
        <Button variant="ghost" className="w-fit gap-2" onClick={() => setStep("pick-task1")}>
          <ArrowLeft className="size-4" />
          {t("actions.back")}
        </Button>
        <QuestionPicker
          task="task2"
          onSelect={(question) => {
            setSelectedTask2(question);
            setStep("confirm");
          }}
        />
      </SetupShell>
    );
  }

  if (step === "confirm" && selectedTask1 && selectedTask2) {
    return (
      <SetupShell title={t("fullTest.setup.confirmTitle")}>
        <div className="grid gap-4 md:grid-cols-2">
          <SelectedQuestionPreview label={t("fullTest.setup.task1Label")} question={selectedTask1} />
          <SelectedQuestionPreview label={t("fullTest.setup.task2Label")} question={selectedTask2} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setStep("mode")}>{t("actions.back")}</Button>
          <Button className="gap-2" onClick={() => onStart(selectedTask1, selectedTask2)}>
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
      <div className="grid gap-4 md:grid-cols-2">
        <ModeCard
          icon={MousePointerClick}
          title={t("fullTest.setup.manualLabel")}
          description={t("fullTest.setup.manualDesc")}
          onClick={() => setStep("pick-task1")}
        />
        <ModeCard
          icon={isRandomLoading ? Loader2 : Shuffle}
          title={t("fullTest.setup.randomLabel")}
          description={t("fullTest.setup.randomDesc")}
          onClick={handleRandom}
          disabled={isRandomLoading}
          spinning={isRandomLoading}
        />
      </div>
    </SetupShell>
  );
}
