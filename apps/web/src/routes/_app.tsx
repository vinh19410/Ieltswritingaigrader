import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "../app/auth/auth-context";
import { AppShell } from "../app/app-shell";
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
  const { isSignedIn, isLoaded } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in" });
    }
  }, [isLoaded, isSignedIn, navigate]);

  if (!isLoaded || !isSignedIn) return null;

  return (
      <ProductDeviceGuard>
        <OnboardingGuard />
        <AppShell />
      </ProductDeviceGuard>
  );
}
