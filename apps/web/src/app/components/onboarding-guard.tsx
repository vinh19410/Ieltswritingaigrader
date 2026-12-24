import { useQuery } from "@tanstack/react-query";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "../auth/auth-context";
import { onboardingStatusQueryOptions } from "../server-state-query-options";

export function OnboardingGuard() {
  const { isSignedIn, isLoaded } = useAuth();
  const navigate = useNavigate();
  const { pathname, href } = useLocation();
  const { data, isLoading } = useQuery({
    ...onboardingStatusQueryOptions(),
    enabled: isLoaded && isSignedIn === true,
  });

  useEffect(() => {
    if (!isLoaded || !isSignedIn || isLoading || !data) return;

    if (!data.completed && pathname !== "/onboarding") {
      void navigate({ to: "/onboarding", search: { returnUrl: href } });
    }
  }, [data, isLoading, isLoaded, isSignedIn, pathname, href, navigate]);

  return null;
}
