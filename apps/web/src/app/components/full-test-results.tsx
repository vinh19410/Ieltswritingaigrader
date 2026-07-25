import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AlertCircle, History, RotateCcw } from "lucide-react";
import {
  useAppFlowStore,
  type GradingResult,
  type QuestionSummary,
} from "../app-flow-store";
import type { WritingQuestion } from "./writing-questions";
import { GradingResults } from "./GradingResults";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { fullTestOverallBand } from "./full-test-overall-band";
import { FullTestNoResponsePanel } from "./full-test-no-response-panel";
import { getFullTestTaskBand, isNoResponseResult } from "./full-test-result-display";
import { FullTestResultsSummary } from "./full-test-results-summary";
import { GradingResultExportButton } from "./grading-result-export-button";
import { GradingResultEmailButton } from "./grading-result-email-button";
import { GradingPostGradeAutoEmail } from "./grading-post-grade-auto-email";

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
      showExport={false}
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
  const fullTestSessionId = useAppFlowStore((state) => state.fullTestSessionId);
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

  const hasBothResults = Boolean(task1Result && task2Result);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{t("fullTest.badge")}</p>
          <h1 className="text-2xl font-bold">{t("fullTest.results.title")}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <GradingResultExportButton
            mode="full-test"
            task1Result={task1Result}
            task2Result={task2Result}
            task1EssayContent={task1EssayContent}
            task2EssayContent={task2EssayContent}
            task1Question={task1QuestionSummary}
            task2Question={task2QuestionSummary}
            fullTestSessionId={fullTestSessionId}
          />
          <GradingResultEmailButton
            mode="full-test"
            task1Result={task1Result}
            task2Result={task2Result}
            task1EssayContent={task1EssayContent}
            task2EssayContent={task2EssayContent}
            task1Question={task1QuestionSummary}
            task2Question={task2QuestionSummary}
            fullTestSessionId={fullTestSessionId}
          />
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

      <GradingPostGradeAutoEmail
        mode="full-test"
        task1Result={task1Result}
        task2Result={task2Result}
        task1EssayContent={task1EssayContent}
        task2EssayContent={task2EssayContent}
        task1Question={task1QuestionSummary}
        task2Question={task2QuestionSummary}
        fullTestSessionId={fullTestSessionId}
      />

      <FullTestResultsSummary
        task1Result={task1Result}
        task2Result={task2Result}
        averageBand={averageBand}
      />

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
        {task1Result && isNoResponseResult(task1Result) ? (
          <FullTestNoResponsePanel
            question={task1QuestionSummary}
            onNewEssay={handleNewTest}
          />
        ) : task1Result ? (
          <ResultPanel
            result={task1Result}
            essayContent={task1EssayContent}
            question={task1QuestionSummary}
            onNewEssay={handleNewTest}
          />
        ) : null}
        {task2Result && isNoResponseResult(task2Result) ? (
          <FullTestNoResponsePanel
            question={task2QuestionSummary}
            onNewEssay={handleNewTest}
          />
        ) : task2Result ? (
          <ResultPanel
            result={task2Result}
            essayContent={task2EssayContent}
            question={task2QuestionSummary}
            onNewEssay={handleNewTest}
          />
        ) : null}
      </div>

      <Tabs defaultValue={task1Result ? "task1" : "task2"} className="2xl:hidden">
        <TabsList className={`grid w-full ${hasBothResults ? "grid-cols-2" : "grid-cols-1"}`}>
          {task1Result && <TabsTrigger value="task1">{t("fullTest.results.task1Tab")}</TabsTrigger>}
          {task2Result && <TabsTrigger value="task2">{t("fullTest.results.task2Tab")}</TabsTrigger>}
        </TabsList>
        {task1Result && isNoResponseResult(task1Result) ? (
          <TabsContent value="task1" className="mt-4">
            <FullTestNoResponsePanel
              question={task1QuestionSummary}
              onNewEssay={handleNewTest}
            />
          </TabsContent>
        ) : task1Result ? (
          <TabsContent value="task1" className="mt-4">
            <ResultPanel
              result={task1Result}
              essayContent={task1EssayContent}
              question={task1QuestionSummary}
              onNewEssay={handleNewTest}
            />
          </TabsContent>
        ) : null}
        {task2Result && isNoResponseResult(task2Result) ? (
          <TabsContent value="task2" className="mt-4">
            <FullTestNoResponsePanel
              question={task2QuestionSummary}
              onNewEssay={handleNewTest}
            />
          </TabsContent>
        ) : task2Result ? (
          <TabsContent value="task2" className="mt-4">
            <ResultPanel
              result={task2Result}
              essayContent={task2EssayContent}
              question={task2QuestionSummary}
              onNewEssay={handleNewTest}
            />
          </TabsContent>
        ) : null}
      </Tabs>

      {!task1Result && !task2Result && (
        <p className="py-12 text-center text-muted-foreground">{t("fullTest.results.empty")}</p>
      )}
    </div>
  );
}
