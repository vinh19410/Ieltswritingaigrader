import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { sanitizeOnboardingReturnUrl } from "../app/auth-return-url";
import { ErrorState } from "../app/components/error-state";
import { WriteBuddyLogo } from "../app/components/writebuddy-logo";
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
  const { t } = useTranslation("onboarding");
  const returnUrl = sanitizeOnboardingReturnUrl(Route.useSearch().returnUrl);
  const { data, isLoading, isError, refetch } = useQuery(onboardingStatusQueryOptions());

  useEffect(() => {
    if (isLoading || !data) return;
    if (data.completed) {
      void navigate({ href: returnUrl });
    }
  }, [data, isLoading, navigate, returnUrl]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-center border-b bg-background/90 px-4 backdrop-blur-md">
        <WriteBuddyLogo size={28} />
      </header>

      <main className="flex flex-1 flex-col">
        {isError ? (
          <div className="flex flex-1 items-center justify-center p-4">
            <ErrorState
              headingLevel={1}
              title={t("status.loadFailed")}
              description={t("status.loadFailedHint")}
              onRetry={() => void refetch()}
            />
          </div>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
