import { createFileRoute } from "@tanstack/react-router";
import { DrillExercises } from "../../app/components/DrillExercises";

interface DrillsSearch {
  category?: string;
}

export const Route = createFileRoute("/_app/drills")({
  validateSearch: (search: Record<string, unknown>): DrillsSearch => ({
    category: typeof search.category === "string" ? search.category : undefined,
  }),
  component: DrillExercises,
});
