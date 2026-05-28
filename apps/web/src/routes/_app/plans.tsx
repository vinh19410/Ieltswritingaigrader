import { createFileRoute } from "@tanstack/react-router";
import { SubscriptionPlans } from "../../app/components/SubscriptionPlans";

export const Route = createFileRoute("/_app/plans")({
  component: SubscriptionPlans,
});
