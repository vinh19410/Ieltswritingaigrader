import { createFileRoute } from "@tanstack/react-router";
import { SubscriptionPlans } from "../../app/components/SubscriptionPlans";

export const Route = createFileRoute("/_fullscreen/plans")({
  component: PlansPage,
});

function PlansPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6 md:py-10">
      <SubscriptionPlans />
    </div>
  );
}
