import { useQuery } from "@tanstack/react-query";
import { getSubscription } from "../api-client";

export function useSubscription() {
  return useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscription,
    staleTime: 60 * 1000,
  });
}

export function useHasActiveSubscription(): boolean {
  return useSubscription().data?.status === "active";
}
