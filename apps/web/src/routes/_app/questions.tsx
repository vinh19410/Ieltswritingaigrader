import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAppFlowStore } from "../../app/app-flow-store";
import { QuestionSelection, type QuestionSelectionTab } from "../../app/components/question-selection";
import { GradingInProgressOverlay } from "../../app/components/grading-in-progress-overlay";
import type { WritingQuestion } from "../../app/components/writing-questions";
import { useGradingSubmission } from "../../app/use-grading-submission";

export const Route = createFileRoute("/_app/questions")({
  validateSearch: (search: Record<string, unknown>): { tab?: QuestionSelectionTab } => ({
    tab: search.tab === "full-test" ? "full-test" : search.tab === "custom" ? "custom" : undefined,
  }),
  component: QuestionsRoute,
});

function QuestionsRoute() {
  const navigate = useNavigate();
  const { tab } = Route.useSearch();
  const setSelectedQuestion = useAppFlowStore((state) => state.setSelectedQuestion);
  const setFullTestQuestions = useAppFlowStore((state) => state.setFullTestQuestions);
  const { submit, submitFile, isPending } = useGradingSubmission();

  const handleQuestionSelect = (question: WritingQuestion) => {
    setSelectedQuestion(question);
    void navigate({ to: "/submit/$questionId", params: { questionId: question.id }, search: { revise: false } });
  };

  const handleFullTestStart = (task1Question: WritingQuestion, task2Question: WritingQuestion) => {
    setFullTestQuestions(task1Question, task2Question);
    void navigate({ to: "/full-test" });
  };

  return (
    <>
      {isPending && <GradingInProgressOverlay fullPage />}
      <QuestionSelection
        defaultTab={tab}
        onSelectQuestion={handleQuestionSelect}
        onStartFullTest={handleFullTestStart}
        onSubmitCustomEssay={submit}
        onSubmitCustomEssayWithFile={submitFile}
        isCustomGrading={isPending}
      />
    </>
  );
}
