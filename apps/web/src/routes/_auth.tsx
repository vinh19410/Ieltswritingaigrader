import { createFileRoute, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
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
  const { pathname, search } = useLocation();
  const returnUrl = (search as { returnUrl?: string }).returnUrl;
  const safeReturnUrl = sanitizeAuthReturnUrl(returnUrl);
  // These pages finish their own work whoever is signed in, then navigate themselves.
  const isCallback = isAuthCallbackPath(pathname);

  useEffect(() => {
    if (isLoaded && isSignedIn && !isCallback) {
      void navigate({ href: safeReturnUrl });
    }
  }, [isCallback, isLoaded, isSignedIn, navigate, safeReturnUrl]);

  if (!isCallback && (!isLoaded || isSignedIn)) return null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 dark:from-gray-900 dark:to-gray-800 p-4">
      <Outlet />
    </div>
  );
}
