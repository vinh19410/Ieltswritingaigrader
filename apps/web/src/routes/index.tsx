import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "../app/auth/auth-context";
import { LandingPage } from "../app/components/landing-page";
import { MaintenanceGate } from "../app/components/maintenance-gate";

export const Route = createFileRoute("/")({
  component: LandingPageRoute,
});

function SignedInRedirectToQuestions() {
  const navigate = useNavigate();

  useEffect(() => {
    void navigate({ to: "/questions" });
  }, [navigate]);

  return null;
}

function LandingPageRoute() {
  const { isSignedIn, isLoaded } = useAuth();

  if (!isLoaded) return null;

  if (isSignedIn) {
    return (
      <MaintenanceGate>
        <SignedInRedirectToQuestions />
      </MaintenanceGate>
    );
  }

  return <LandingPage />;
}
