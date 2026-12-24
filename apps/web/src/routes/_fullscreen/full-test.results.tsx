import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "../../app/auth/auth-context";
import { useAppFlowStore } from "../../app/app-flow-store";
import { FullTestResults } from "../../app/components/full-test-results";

export const Route = createFileRoute("/_fullscreen/full-test/results")({
  component: FullTestResultsRoute,
});

function FullTestResultsRoute() {
  const navigate = useNavigate();
  const { isLoaded, isSignedIn } = useAuth();
  const task1Result = useAppFlowStore((state) => state.task1Result);
  const task2Result = useAppFlowStore((state) => state.task2Result);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in", search: { returnUrl: "/full-test/results" } });
      return;
    }
    if (isLoaded && !task1Result && !task2Result) {
      void navigate({ to: "/questions", search: { tab: "full-test" } });
    }
  }, [isLoaded, isSignedIn, navigate, task1Result, task2Result]);

  if (!isLoaded || !isSignedIn || (!task1Result && !task2Result)) return null;

  return <FullTestResults />;
}
