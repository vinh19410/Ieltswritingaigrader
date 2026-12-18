import { useAuth } from "@clerk/clerk-react";
import { createFileRoute, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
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
  const { search } = useLocation();
  const returnUrl = (search as { returnUrl?: string }).returnUrl;
  const safeReturnUrl = sanitizeAuthReturnUrl(returnUrl);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      void navigate({ href: safeReturnUrl });
    }
  }, [isLoaded, isSignedIn, navigate, safeReturnUrl]);

  if (!isLoaded || isSignedIn) return null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 dark:from-gray-900 dark:to-gray-800 p-4">
      <Outlet />
    </div>
  );
}
