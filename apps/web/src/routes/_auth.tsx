import { createFileRoute, Outlet, useMatches, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { isAuthCallbackPath } from "../app/auth/auth-callback-url";
import { useAuth } from "../app/auth/auth-context";
import { sanitizeAuthReturnUrl } from "../app/auth-return-url";
import { MaintenanceGate } from "../app/components/maintenance-gate";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
});

function AuthLayout() {
  return (
    <MaintenanceGate>
      <AuthLayoutInner />
    </MaintenanceGate>
  );
}

function AuthLayoutInner() {
  const { isSignedIn, isLoaded } = useAuth();
  const navigate = useNavigate();
  // The page on screen, not the address: that one changes as soon as the next page
  // starts loading, and this layout would then navigate again without a `returnUrl`.
  const page = useMatches({
    select: (matches) => matches.find(({ routeId }) => routeId.startsWith("/_auth/")),
  });
  const hasPage = page !== undefined;
  const returnUrl = (page?.search as { returnUrl?: string } | undefined)?.returnUrl;
  const safeReturnUrl = sanitizeAuthReturnUrl(returnUrl);
  // These pages finish their own work whoever is signed in, then navigate themselves.
  const isCallback = hasPage && isAuthCallbackPath(page.pathname);
  // Back, pressed while the next page loads, returns to the same page here. Waiting for
  // the router to settle makes that a new visit; otherwise nothing below would change.
  const isSettled = useRouterState({ select: (state) => !state.isLoading });

  useEffect(() => {
    if (isSettled && hasPage && isLoaded && isSignedIn && !isCallback) {
      void navigate({ href: safeReturnUrl });
    }
  }, [hasPage, isCallback, isLoaded, isSettled, isSignedIn, navigate, safeReturnUrl]);

  if (!isCallback && (!isLoaded || isSignedIn)) return null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 dark:from-gray-900 dark:to-gray-800 p-4">
      <Outlet />
    </div>
  );
}
