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

    if (!data.completed && pathname !== "/onboarding") {
      void navigate({ to: "/onboarding" });
    }
  }, [data, isLoading, pathname, navigate]);

  return null;
}
