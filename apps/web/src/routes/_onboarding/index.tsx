import { createFileRoute } from "@tanstack/react-router";
import { OnboardingWizard } from "../../app/components/onboarding/onboarding-wizard";

export const Route = createFileRoute("/_onboarding/")({
  component: OnboardingPage,
});

function OnboardingPage() {
  return (
    <div className="flex min-h-[calc(100vh-64px)] items-center justify-center">
      <div className="w-full max-w-3xl px-4">
        <OnboardingWizard />
      </div>
    </div>
  );
}
