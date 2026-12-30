import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { History, RotateCcw, TriangleAlert } from "lucide-react";
import {
  useAppFlowStore,
  type FullTestDisplayResult,
  type QuestionSummary,
} from "../app-flow-store";
import type { WritingQuestion } from "./writing-questions";
import { EmptyState } from "./empty-state";
import { GradingResults } from "./GradingResults";
import { PageHeader } from "./page-header";
import { Alert, AlertDescription } from "./ui/alert";
import { StreakResult } from "./streak/streak-result";
import { Button } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { cn } from "./ui/utils";
import { fullTestOverallBand } from "./full-test-overall-band";
import { FullTestNoResponsePanel } from "./full-test-no-response-panel";
import { getFullTestTaskBand, isNoResponseResult } from "./full-test-result-display";
import { FullTestResultsSummary } from "./full-test-results-summary";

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
  result: FullTestDisplayResult;
  essayContent: string | null;
  question: QuestionSummary | null;
  onNewEssay: () => void;
}) {
  if (isNoResponseResult(result)) {
    return <FullTestNoResponsePanel question={question} onNewEssay={onNewEssay} />;
  }
  return (
    <GradingResults
      result={result}
      onNewEssay={onNewEssay}
      essayContent={essayContent ?? undefined}
      question={question}
      variant="embedded"
    />
  );
}

export function FullTestResults() {
  const { t } = useTranslation(["common", "exam"]);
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
    return fullTestOverallBand(
      getFullTestTaskBand(task1Result) ?? 0,
      getFullTestTaskBand(task2Result) ?? 0,
    );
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

  const taskPanels = [
    {
      value: "task1",
      label: t("fullTest.results.task1Tab"),
      result: task1Result,
      essayContent: task1EssayContent,
      question: task1QuestionSummary,
    },
    {
      value: "task2",
      label: t("fullTest.results.task2Tab"),
      result: task2Result,
      essayContent: task2EssayContent,
      question: task2QuestionSummary,
    },
  ].flatMap(({ result, ...panel }) => (result ? [{ ...panel, result }] : []));

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 md:px-6 2xl:max-w-[1800px]">
      <PageHeader
        title={t("fullTest.results.title")}
        description={taskPanels.length > 0 ? t("exam:results.description") : undefined}
        actions={
          <>
            <Button variant="outline" onClick={() => void navigate({ to: "/submissions" })}>
              <History aria-hidden="true" />
              {t("fullTest.results.viewHistory")}
            </Button>
            <Button onClick={handleNewTest}>
              <RotateCcw aria-hidden="true" />
              {t("fullTest.results.retry")}
            </Button>
          </>
        }
      />

      <StreakResult submissionIds={taskPanels.map(({ result }) => (isNoResponseResult(result) ? undefined : result.submissionId))} />

      {taskPanels.length === 0 ? (
        <EmptyState
          title={t("fullTest.results.empty")}
          description={t("exam:results.emptyDescription")}
        />
      ) : (
        <FullTestResultsSummary
          task1Result={task1Result}
          task2Result={task2Result}
          averageBand={averageBand}
        />
      )}

      {task1Result && !task2Result && (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden="true" />
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{task2Error ?? t("fullTest.results.task2Failed")}</span>
            {task2Question && (
              <Button size="sm" variant="outline" className="text-foreground" onClick={handleRetryTask2}>
                <RotateCcw aria-hidden="true" />
                {t("fullTest.results.retryTask2")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {taskPanels.length > 0 && (
        <>
          <div className={cn("hidden gap-6 2xl:grid", taskPanels.length > 1 && "2xl:grid-cols-2")}>
            {taskPanels.map((panel) => (
              <section key={panel.value} aria-label={panel.label} className="min-w-0">
                <ResultPanel
                  result={panel.result}
                  essayContent={panel.essayContent}
                  question={panel.question}
                  onNewEssay={handleNewTest}
                />
              </section>
            ))}
          </div>

          <Tabs defaultValue={taskPanels[0]?.value} className="2xl:hidden">
            <TabsList className="w-full">
              {taskPanels.map((panel) => (
                <TabsTrigger key={panel.value} value={panel.value}>
                  {panel.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {taskPanels.map((panel) => (
              <TabsContent key={panel.value} value={panel.value} className="mt-4">
                <ResultPanel
                  result={panel.result}
                  essayContent={panel.essayContent}
                  question={panel.question}
                  onNewEssay={handleNewTest}
                />
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
    </div>
  );
}
