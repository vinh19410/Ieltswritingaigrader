import { createFileRoute } from "@tanstack/react-router";
import { DrillExercises } from "../../app/components/DrillExercises";

export const Route = createFileRoute("/_app/drills")({
  component: DrillExercises,
});
