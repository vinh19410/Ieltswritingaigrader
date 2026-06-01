import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAppFlowStore } from "../../app/app-flow-store";
import { GradingResults } from "../../app/components/GradingResults";

export const Route = createFileRoute("/_app/results")({
  component: ResultsRoute,
});

function ResultsRoute() {
  const navigate = useNavigate();
  const gradingResult = useAppFlowStore((state) => state.gradingResult);
  const resetFlow = useAppFlowStore((state) => state.resetFlow);

  if (!gradingResult) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        Submit an essay to see results
      </div>
    );
  }

  return (
    <GradingResults
      result={gradingResult}
      onNewEssay={() => {
        resetFlow();
        void navigate({ to: "/questions" });
      }}
      onViewDrills={() => {
        const topCategory = gradingResult.errors?.[0]?.category;
        void navigate({ to: "/drills", search: topCategory ? { category: topCategory } : {} });
      }}
    />
  );
}
