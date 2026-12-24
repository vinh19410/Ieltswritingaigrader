import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "../app/app-shell";
import { useSignInRedirect } from "../app/auth/use-sign-in-redirect";
import { MaintenanceGate } from "../app/components/maintenance-gate";
import { OnboardingGuard } from "../app/components/onboarding-guard";
import { ProductDeviceGuard } from "../app/components/product-device-guard";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  return (
    <MaintenanceGate>
      <AppLayoutInner />
    </MaintenanceGate>
  );
}

function AppLayoutInner() {
  const { isAllowed } = useSignInRedirect();

  if (!isAllowed) return null;

  return (
      <ProductDeviceGuard>
        <OnboardingGuard />
        <AppShell />
      </ProductDeviceGuard>
  );
}
