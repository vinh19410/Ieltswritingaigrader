import { createFileRoute } from "@tanstack/react-router";
import { QuestionSelection } from "../app/components/question-selection";
import { useAppFlow } from "../app/app-flow-context";

export const Route = createFileRoute("/questions")({
  component: QuestionsRoute,
});

function QuestionsRoute() {
  const { handleQuestionSelect } = useAppFlow();

  return <QuestionSelection onSelectQuestion={handleQuestionSelect} />;
}
