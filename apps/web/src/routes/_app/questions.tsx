import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAppFlowStore } from "../../app/app-flow-store";
import { QuestionSelection } from "../../app/components/question-selection";
import type { WritingQuestion } from "../../app/components/writing-questions";

export const Route = createFileRoute("/_app/questions")({
  component: QuestionsRoute,
});

function QuestionsRoute() {
  const navigate = useNavigate();
  const setSelectedQuestion = useAppFlowStore((state) => state.setSelectedQuestion);

  const handleQuestionSelect = (question: WritingQuestion) => {
    setSelectedQuestion(question);
    void navigate({ to: "/submit/$questionId", params: { questionId: question.id }, search: { revise: false } });
  };

  return <QuestionSelection onSelectQuestion={handleQuestionSelect} />;
}
