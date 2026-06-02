import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap } from "lucide-react";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { onboardingStatusQueryOptions } from "../app/server-state-query-options";
import { useEffect } from "react";

export const Route = createFileRoute("/_onboarding")({
  component: OnboardingLayout,
});

function OnboardingLayout() {
  return (
    <AuthTokenProvider>
      <OnboardingLayoutInner />
    </AuthTokenProvider>
  );
}

function OnboardingLayoutInner() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery(onboardingStatusQueryOptions());

  useEffect(() => {
    if (isLoading || !data) return;
    if (data.completed) {
      void navigate({ to: "/questions" });
    }
  }, [data, isLoading, navigate]);

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-20 flex items-center justify-center border-b bg-background/95 px-4 py-3 backdrop-blur">
        <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
          <GraduationCap className="size-4 text-primary" />
          IELTS Writing AI Grader
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
