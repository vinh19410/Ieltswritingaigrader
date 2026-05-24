import { createFileRoute } from "@tanstack/react-router";
import { DrillExercises } from "../app/components/DrillExercises";

export const Route = createFileRoute("/drills")({
  component: DrillExercises,
});
