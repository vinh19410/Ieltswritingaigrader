import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAppFlowStore } from "../../app/app-flow-store";
import { FullTestResults } from "../../app/components/full-test-results";

export const Route = createFileRoute("/_fullscreen/full-test/results")({
  component: FullTestResultsRoute,
});

/** The parent route shows this page only to a signed-in user with a Full Test. */
function FullTestResultsRoute() {
  const navigate = useNavigate();
  const task1Result = useAppFlowStore((state) => state.task1Result);
  const task2Result = useAppFlowStore((state) => state.task2Result);

  useEffect(() => {
    if (!task1Result && !task2Result) {
      void navigate({ to: "/questions", search: { tab: "full-test" } });
    }
  }, [navigate, task1Result, task2Result]);

  if (!task1Result && !task2Result) return null;

  return <FullTestResults />;
}
