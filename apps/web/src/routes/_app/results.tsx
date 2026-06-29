import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAppFlowStore } from "../../app/app-flow-store";
import { GradingResults } from "../../app/components/GradingResults";
import { QuotaUsageBanner } from "../../app/components/quota-usage-banner";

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

  if (!gradingResult) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        Submit an essay to see results
      </div>
    );
  }

  const onReviseEssay = selectedQuestion
    ? () => {
        void navigate({
          to: '/submit/$questionId',
          params: { questionId: selectedQuestion.id },
          search: { revise: true },
        });
      }
    : undefined;

  return (
    <div className="space-y-4">
      {quotaInfo && <QuotaUsageBanner quota={quotaInfo} />}
      <GradingResults
        result={gradingResult}
        question={resultQuestionSummary ?? selectedQuestion}
        essayContent={essayContent ?? undefined}
        previousResult={previousResult}
        onReviseEssay={onReviseEssay}
        onNewEssay={() => {
          resetFlow();
          void navigate({ to: "/questions" });
        }}
      />
    </div>
  );
}
