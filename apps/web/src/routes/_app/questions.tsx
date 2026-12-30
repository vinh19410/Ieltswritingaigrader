import { useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PenLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAppFlowStore } from "../../app/app-flow-store";
import { QuestionSelection, type QuestionSelectionTab } from "../../app/components/question-selection";
import { GradingInProgressOverlay } from "../../app/components/grading-in-progress-overlay";
import { PageHeader } from "../../app/components/page-header";
import { QuestionStatsStrip } from "../../app/components/question-stats-strip";
import { StreakCard } from "../../app/components/streak/streak-card";
import { Button } from "../../app/components/ui/button";
import type { WritingQuestion } from "../../app/components/writing-questions";
import { useGradingSubmission } from "../../app/use-grading-submission";
import {
  createCustomQuestionFormState,
  parseQuestionsSearch,
} from "../../app/revision-flow";

export const Route = createFileRoute("/_app/questions")({
  validateSearch: parseQuestionsSearch,
  component: QuestionsRoute,
});

function QuestionsRoute() {
  const { t } = useTranslation("questions");
  const navigate = useNavigate();
  const { tab, revise } = Route.useSearch();
  const setSelectedQuestion = useAppFlowStore((state) => state.setSelectedQuestion);
  const setFullTestQuestions = useAppFlowStore((state) => state.setFullTestQuestions);
  const selectedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const revisionEssayContent = useAppFlowStore((state) => state.revisionEssayContent);
  const isCustomRevision = tab === "custom" && revise === true;
  const customQuestionFormState = createCustomQuestionFormState({
    isRevision: isCustomRevision,
    selectedQuestion,
    revisionEssayContent,
  });
  const { submit, submitFile, isPending } = useGradingSubmission({ isRevision: isCustomRevision });

  const questionListRef = useRef<HTMLDivElement>(null);
  const goToQuestionList = () => {
    questionListRef.current?.scrollIntoView({ block: "start" });
    questionListRef.current?.focus({ preventScroll: true });
  };

  const handleQuestionSelect = (question: WritingQuestion) => {
    setSelectedQuestion(question);
    void navigate({ to: "/submit/$questionId", params: { questionId: question.id }, search: { revise: false } });
  };

  const handleFullTestStart = (task1Question: WritingQuestion, task2Question: WritingQuestion) => {
    setFullTestQuestions(task1Question, task2Question);
    void navigate({ to: "/full-test" });
  };

  // `revise` stays in the URL across tabs so that coming back still shows the essay being revised.
  const keepRevision = revise ? { revise } : {};

  const handleTabChange = (nextTab: QuestionSelectionTab) => {
    const isUrlTab = nextTab === "custom" || nextTab === "full-test";
    void navigate({
      to: "/questions",
      search: { ...(isUrlTab ? { tab: nextTab } : {}), ...keepRevision },
      replace: true,
      resetScroll: false,
    });
  };

  return (
    <div className="relative flex flex-col gap-6">
      {isPending && <GradingInProgressOverlay />}
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild variant="outline">
            <Link to="/questions" search={{ tab: "custom", ...keepRevision }}>
              <PenLine aria-hidden="true" />
              {t("writeYourOwn")}
            </Link>
          </Button>
        }
      />
      <StreakCard onWrite={goToQuestionList} />
      <QuestionStatsStrip />
      <div ref={questionListRef} tabIndex={-1} className="scroll-mt-18 outline-none md:scroll-mt-4">
        <QuestionSelection
          urlTab={tab}
          onTabChange={handleTabChange}
          onSelectQuestion={handleQuestionSelect}
          onStartFullTest={handleFullTestStart}
          onSubmitCustomEssay={submit}
          onSubmitCustomEssayWithFile={submitFile}
          isCustomGrading={isPending}
          customQuestionFormState={customQuestionFormState}
          isCustomRevision={isCustomRevision}
        />
      </div>
    </div>
  );
}
