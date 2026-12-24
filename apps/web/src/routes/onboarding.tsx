import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, RefreshCw } from "lucide-react";
import { WriteBuddyIcon } from "../app/components/writebuddy-logo";
import { sanitizeOnboardingReturnUrl } from "../app/auth-return-url";
import { MaintenanceGate } from "../app/components/maintenance-gate";
import { onboardingStatusQueryOptions } from "../app/server-state-query-options";
import { useEffect } from "react";

export const Route = createFileRoute("/onboarding")({
  validateSearch: (search: Record<string, unknown>): { returnUrl?: string } => ({
    returnUrl: typeof search.returnUrl === "string" ? search.returnUrl : undefined,
  }),
  component: OnboardingLayout,
});

function OnboardingLayout() {
  return (
    <MaintenanceGate>
      <OnboardingLayoutInner />
    </MaintenanceGate>
  );
}

function OnboardingLayoutInner() {
  const navigate = useNavigate();
  const returnUrl = sanitizeOnboardingReturnUrl(Route.useSearch().returnUrl);
  const { data, isLoading, isError, error, refetch } = useQuery(onboardingStatusQueryOptions());

  useEffect(() => {
    if (isLoading || !data) return;
    if (data.completed) {
      void navigate({ href: returnUrl });
    }
  }, [data, isLoading, navigate, returnUrl]);

  if (isError) {
    return (
      <div className="flex min-h-screen flex-col bg-muted/30">
        <header className="sticky top-0 z-20 flex items-center justify-center border-b bg-background/95 px-4 py-3 backdrop-blur">
          <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
            <WriteBuddyIcon size={16} />
            WriteBuddy
          </div>
        </header>
        <main className="flex flex-1 flex-col items-center justify-center p-4">
          <div className="w-full max-w-md space-y-4 rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-center">
            <AlertCircle className="mx-auto size-8 text-destructive" />
            <p className="text-sm text-destructive">
              {error?.message || "Không thể tải trạng thái onboarding. Vui lòng thử lại."}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <RefreshCw className="size-4" />
              Thử lại
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-20 flex items-center justify-center border-b bg-background/95 px-4 py-3 backdrop-blur">
        <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
          <WriteBuddyIcon size={16} />
          WriteBuddy
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
