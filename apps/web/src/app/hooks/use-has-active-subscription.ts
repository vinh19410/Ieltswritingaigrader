import { useQuery } from "@tanstack/react-query";
import type { SubscriptionResponse } from "@writebuddy/contracts";
import { getSubscription } from "../api-client";

export function useSubscription() {
  return useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscription,
    staleTime: 60 * 1000,
  });
}

/** Same rule as the API: a cancelled plan keeps its benefits until it runs out. */
export function useHasActiveSubscription(): boolean {
  const { data } = useSubscription();
  return data?.status === "active" || getCancelledPlanEnd(data) !== null;
}

/**
 * When a cancelled plan runs out, or null if it is not cancelled or already has.
 * Paying adds to the time left only while the plan is active. For a cancelled plan it
 * would restart the period and lose the days already paid for, so offer no payment until then.
 */
export function getCancelledPlanEnd(subscription: SubscriptionResponse | null | undefined): Date | null {
  if (subscription?.status !== "cancelled") return null;
  const end = new Date(subscription.endDate);
  return end.getTime() > Date.now() ? end : null;
}
