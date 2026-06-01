import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "../app/app-shell";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { OnboardingGuard } from "../app/components/onboarding-guard";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  return (
    <AuthTokenProvider>
      <OnboardingGuard />
      <AppShell />
    </AuthTokenProvider>
  );
}
