import { createFileRoute } from "@tanstack/react-router";
import { useAppFlow } from "../app/app-flow-context";
import { EssaySubmission } from "../app/components/EssaySubmission";

export const Route = createFileRoute("/submit")({
  component: SubmitRoute,
});

function SubmitRoute() {
  const {
    selectedQuestion,
    handleChooseDifferentQuestion,
    handleEssaySubmit,
  } = useAppFlow();

  return (
    <EssaySubmission
      selectedQuestion={selectedQuestion}
      onChooseDifferentQuestion={handleChooseDifferentQuestion}
      onSubmit={handleEssaySubmit}
    />
  );
}
