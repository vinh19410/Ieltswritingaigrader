import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAppFlowStore } from "../../app/app-flow-store";
import { QuestionSelection, type QuestionSelectionTab } from "../../app/components/question-selection";
import { GradingInProgressOverlay } from "../../app/components/grading-in-progress-overlay";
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

  const handleQuestionSelect = (question: WritingQuestion) => {
    setSelectedQuestion(question);
    void navigate({ to: "/submit/$questionId", params: { questionId: question.id }, search: { revise: false } });
  };

  const handleFullTestStart = (task1Question: WritingQuestion, task2Question: WritingQuestion) => {
    setFullTestQuestions(task1Question, task2Question);
    void navigate({ to: "/full-test" });
  };

  return (
    <div className="relative">
      {isPending && <GradingInProgressOverlay />}
      <QuestionSelection
        defaultTab={tab}
        onSelectQuestion={handleQuestionSelect}
        onStartFullTest={handleFullTestStart}
        onSubmitCustomEssay={submit}
        onSubmitCustomEssayWithFile={submitFile}
        isCustomGrading={isPending}
        customQuestionFormState={customQuestionFormState}
        isCustomRevision={isCustomRevision}
      />
    </div>
  );
}
