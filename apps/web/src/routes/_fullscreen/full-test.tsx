import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "../../app/auth/auth-context";
import { FullTestSession } from "../../app/components/full-test-session";
import { useAppFlowStore } from "../../app/app-flow-store";

export const Route = createFileRoute("/_fullscreen/full-test")({
  component: FullTestRoute,
});

function FullTestRoute() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { isLoaded, isSignedIn } = useAuth();
  const task1Question = useAppFlowStore((state) => state.task1Question);
  const task2Question = useAppFlowStore((state) => state.task2Question);
  // A graded test stays stored for its results page, and must not be submitted again.
  const isGraded = useAppFlowStore((state) => Boolean(state.task1Result || state.task2Result));
  const isExamPage = pathname === "/full-test";

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in", search: { returnUrl: "/full-test" } });
      return;
    }
    if (isLoaded && (!task1Question || !task2Question)) {
      void navigate({ to: "/questions", search: { tab: "full-test" } });
      return;
    }
    if (isLoaded && isExamPage && isGraded) {
      void navigate({ to: "/full-test/results", replace: true });
    }
  }, [isExamPage, isGraded, isLoaded, isSignedIn, navigate, task1Question, task2Question]);

  if (!isLoaded || !isSignedIn || !task1Question || !task2Question) return null;

  if (!isExamPage) return <Outlet />;

  return isGraded ? null : <FullTestSession />;
}
