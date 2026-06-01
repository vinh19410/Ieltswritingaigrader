import { createFileRoute } from "@tanstack/react-router";
import { OnboardingWizard } from "../../app/components/onboarding/onboarding-wizard";

export const Route = createFileRoute("/_app/onboarding")({
  component: OnboardingPage,
});

function OnboardingPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-2xl">
        <OnboardingWizard />
      </div>
    </div>
  );
}
