import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AlertCircle, History, RotateCcw } from "lucide-react";
import { useAppFlowStore, type GradingResult, type QuestionSummary } from "../app-flow-store";
import type { WritingQuestion } from "./writing-questions";
import { GradingResults } from "./GradingResults";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

function roundToNearestHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function toQuestionSummary(question: WritingQuestion | null): QuestionSummary | null {
  if (!question) return null;
  return {
    task: question.task,
    type: question.type,
    title: question.title,
    prompt: question.prompt,
    ...(question.imageUrl ? { imageUrl: question.imageUrl } : {}),
  };
}

function ResultPanel({
  result,
  essayContent,
  question,
  onNewEssay,
}: {
  result: GradingResult;
  essayContent?: string | null;
  question?: QuestionSummary | null;
  onNewEssay: () => void;
}) {
  return (
    <GradingResults
      result={result}
      onNewEssay={onNewEssay}
      essayContent={essayContent ?? undefined}
      question={question}
    />
  );
}

export function FullTestResults() {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const task1Question = useAppFlowStore((state) => state.task1Question);
  const task2Question = useAppFlowStore((state) => state.task2Question);
  const task1Result = useAppFlowStore((state) => state.task1Result);
  const task2Result = useAppFlowStore((state) => state.task2Result);
  const task2Error = useAppFlowStore((state) => state.task2Error);
  const task1EssayContent = useAppFlowStore((state) => state.task1EssayContent);
  const task2EssayContent = useAppFlowStore((state) => state.task2EssayContent);
  const resetFullTest = useAppFlowStore((state) => state.resetFullTest);
  const setSelectedQuestion = useAppFlowStore((state) => state.setSelectedQuestion);

  const averageBand = useMemo(() => {
    if (!task1Result || !task2Result) return null;
    return roundToNearestHalf((task1Result.overallBand + task2Result.overallBand) / 2);
  }, [task1Result, task2Result]);
  const task1QuestionSummary = useMemo(() => toQuestionSummary(task1Question), [task1Question]);
  const task2QuestionSummary = useMemo(() => toQuestionSummary(task2Question), [task2Question]);

  const handleNewTest = () => {
    resetFullTest();
    void navigate({ to: "/questions", search: { tab: "full-test" } });
  };

  const handleRetryTask2 = () => {
    if (!task2Question) return;
    setSelectedQuestion(task2Question);
    void navigate({
      to: "/submit/$questionId",
      params: { questionId: task2Question.id },
      search: { revise: false, fullTestTask2Retry: true },
    });
  };

  const hasBothResults = Boolean(task1Result && task2Result);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{t("fullTest.badge")}</p>
          <h1 className="text-2xl font-bold">{t("fullTest.results.title")}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="gap-2" onClick={() => void navigate({ to: "/submissions" })}>
            <History className="size-4" />
            {t("fullTest.results.viewHistory")}
          </Button>
          <Button className="gap-2" onClick={handleNewTest}>
            <RotateCcw className="size-4" />
            {t("fullTest.results.retry")}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
          <SummaryItem label={t("fullTest.setup.task1Label")} value={task1Result?.overallBand} />
          <SummaryItem label={t("fullTest.setup.task2Label")} value={task2Result?.overallBand} />
          <SummaryItem label={t("fullTest.results.average")} value={averageBand} emphasized />
        </CardContent>
      </Card>

      {task1Result && !task2Result && (
        <Alert>
          <AlertCircle className="size-4" />
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{task2Error ?? t("fullTest.results.task2Failed")}</span>
            {task2Question && (
              <Button size="sm" variant="outline" onClick={handleRetryTask2}>
                {t("fullTest.results.retryTask2")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="hidden gap-5 2xl:grid 2xl:grid-cols-2">
        {task1Result && (
          <ResultPanel
            result={task1Result}
            essayContent={task1EssayContent}
            question={task1QuestionSummary}
            onNewEssay={handleNewTest}
          />
        )}
        {task2Result && (
          <ResultPanel
            result={task2Result}
            essayContent={task2EssayContent}
            question={task2QuestionSummary}
            onNewEssay={handleNewTest}
          />
        )}
      </div>

      <Tabs defaultValue={task1Result ? "task1" : "task2"} className="2xl:hidden">
        <TabsList className={`grid w-full ${hasBothResults ? "grid-cols-2" : "grid-cols-1"}`}>
          {task1Result && <TabsTrigger value="task1">{t("fullTest.results.task1Tab")}</TabsTrigger>}
          {task2Result && <TabsTrigger value="task2">{t("fullTest.results.task2Tab")}</TabsTrigger>}
        </TabsList>
        {task1Result && (
          <TabsContent value="task1" className="mt-4">
            <ResultPanel
              result={task1Result}
              essayContent={task1EssayContent}
              question={task1QuestionSummary}
              onNewEssay={handleNewTest}
            />
          </TabsContent>
        )}
        {task2Result && (
          <TabsContent value="task2" className="mt-4">
            <ResultPanel
              result={task2Result}
              essayContent={task2EssayContent}
              question={task2QuestionSummary}
              onNewEssay={handleNewTest}
            />
          </TabsContent>
        )}
      </Tabs>

      {!task1Result && !task2Result && (
        <p className="py-12 text-center text-muted-foreground">{t("fullTest.results.empty")}</p>
      )}
    </div>
  );
}

function SummaryItem({ label, value, emphasized }: { label: string; value: number | null | undefined; emphasized?: boolean }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        <span className={`text-2xl font-bold tabular-nums ${emphasized ? "text-primary" : ""}`}>
          {value == null ? "-" : value.toFixed(1)}
        </span>
      </div>
    </div>
  );
}
