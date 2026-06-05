import { useQuery } from "@tanstack/react-query";
import { getSubscription } from "../api-client";

export function useHasActiveSubscription(): boolean {
  const { data: subscription } = useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscription,
    staleTime: 60 * 1000,
  });

  return subscription?.status === "active";
}
