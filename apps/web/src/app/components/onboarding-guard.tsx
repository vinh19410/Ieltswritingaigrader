import { useQuery } from "@tanstack/react-query";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { onboardingStatusQueryOptions } from "../server-state-query-options";

export function OnboardingGuard() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data, isLoading } = useQuery(onboardingStatusQueryOptions());

  useEffect(() => {
    if (isLoading || !data) return;

    const isOnboardingRoute = pathname === "/onboarding";

    if (!data.completed && !isOnboardingRoute) {
      void navigate({ to: "/onboarding" });
    } else if (data.completed && isOnboardingRoute) {
      void navigate({ to: "/questions" });
    }
  }, [data, isLoading, pathname, navigate]);

  return null;
}
