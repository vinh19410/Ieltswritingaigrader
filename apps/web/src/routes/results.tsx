import { createFileRoute } from "@tanstack/react-router";
import { useAppFlow } from "../app/app-flow-context";
import { GradingResults } from "../app/components/GradingResults";

export const Route = createFileRoute("/results")({
  component: ResultsRoute,
});

function ResultsRoute() {
  const { gradingResult, handleNewEssay, handleViewDrills } = useAppFlow();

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
      onNewEssay={handleNewEssay}
      onViewDrills={handleViewDrills}
    />
  );
}
