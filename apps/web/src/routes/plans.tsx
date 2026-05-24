import { createFileRoute } from "@tanstack/react-router";
import { SubscriptionPlans } from "../app/components/SubscriptionPlans";

export const Route = createFileRoute("/plans")({
  component: SubscriptionPlans,
});
