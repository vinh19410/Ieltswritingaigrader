import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAppFlowStore } from "../../app/app-flow-store";
import { GradingResults } from "../../app/components/GradingResults";
import { GradingPostGradeAutoEmail } from "../../app/components/grading-post-grade-auto-email";
import { QuotaUsageBanner } from "../../app/components/quota-usage-banner";
import { getRevisionDestination } from "../../app/revision-flow";

export const Route = createFileRoute("/_app/results")({
  component: ResultsRoute,
});

function ResultsRoute() {
  const navigate = useNavigate();
  const gradingResult = useAppFlowStore((state) => state.gradingResult);
  const quotaInfo = useAppFlowStore((state) => state.quotaInfo);
  const resetFlow = useAppFlowStore((state) => state.resetFlow);
  const essayContent = useAppFlowStore((state) => state.revisionEssayContent);
  const previousResult = useAppFlowStore((state) => state.previousGradingResult);
  const selectedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const resultQuestionSummary = useAppFlowStore((state) => state.resultQuestionSummary);
  const revisionDestination = getRevisionDestination(selectedQuestion);

  if (!gradingResult) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        Submit an essay to see results
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {quotaInfo && <QuotaUsageBanner quota={quotaInfo} />}
      <GradingPostGradeAutoEmail mode="single" result={gradingResult} essayContent={essayContent} question={resultQuestionSummary ?? selectedQuestion} />
      <GradingResults
        result={gradingResult}
        question={resultQuestionSummary ?? selectedQuestion}
        essayContent={essayContent ?? undefined}
        previousResult={previousResult}
        onReviseEssay={revisionDestination ? () => void navigate(revisionDestination) : undefined}
        onNewEssay={() => {
          resetFlow();
          void navigate({ to: "/questions" });
        }}
      />
    </div>
  );
}
