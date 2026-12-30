import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useAppFlowStore } from "../../app/app-flow-store";
import { EmptyState } from "../../app/components/empty-state";
import { GradingResults } from "../../app/components/GradingResults";
import { QuotaUsageBanner } from "../../app/components/quota-usage-banner";
import { ResultsBackButton } from "../../app/components/results-back-button";
import { StreakResult } from "../../app/components/streak/streak-result";
import { Button } from "../../app/components/ui/button";
import { getRevisionDestination } from "../../app/revision-flow";

export const Route = createFileRoute("/_app/results")({
  component: ResultsRoute,
});

function ResultsRoute() {
  const { t } = useTranslation("results");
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
      <EmptyState
        headingLevel={1}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Button asChild>
            <Link to="/questions">{t("empty.action")}</Link>
          </Button>
        }
        className="py-20"
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ResultsBackButton fallbackTo="/questions" />
        <StreakResult submissionIds={[gradingResult.submissionId]} />
      </div>
      {quotaInfo && <QuotaUsageBanner quota={quotaInfo} />}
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
