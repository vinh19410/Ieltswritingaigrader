import { createFileRoute, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "../app/auth/auth-context";
import { trackSignOut } from "../app/app-flow-store";
import { AppShell } from "../app/app-shell";
import { buildSignInRedirectHref } from "../app/auth-sign-in-redirect";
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
  const router = useRouter();
  // While another page loads, the address is already that page's, not this one's.
  const isSettled = useRouterState({ select: (state) => !state.isLoading });
  const [hasSignedOut] = useState(trackSignOut);

  useEffect(() => {
    if (!isSettled || !isLoaded || isSignedIn) return;
    // After a sign-out the next user may be someone else, so this page is not for them.
    void navigate({
      href: hasSignedOut() ? "/sign-in" : buildSignInRedirectHref(router.state.location.href),
    });
  }, [hasSignedOut, isLoaded, isSettled, isSignedIn, navigate, router]);

  if (!isLoaded || !isSignedIn) return null;

  return (
      <ProductDeviceGuard>
        <OnboardingGuard />
        <AppShell />
      </ProductDeviceGuard>
  );
}
