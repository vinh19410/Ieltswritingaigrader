import { createFileRoute } from "@tanstack/react-router";
import { OnboardingWizard } from "../../app/components/onboarding/onboarding-wizard";

export const Route = createFileRoute("/onboarding/")({
  component: OnboardingPage,
});

function OnboardingPage() {
  return (
    <div className="flex flex-1 items-start justify-center px-4 py-6 sm:items-center">
      <div className="w-full max-w-140">
        <OnboardingWizard />
      </div>
    </div>
  );
}
