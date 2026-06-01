import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchDrills,
  fetchDrillStats,
  fetchReviewQueue,
  fetchLeaderboard,
  generateDrills,
  submitDrillAnswer,
  type FetchDrillsParams,
  type GenerateDrillsParams,
} from "../api-client";

export function useDrills(filters: FetchDrillsParams) {
  return useQuery({
    queryKey: ["drills", filters] as const,
    queryFn: ({ signal }) => fetchDrills(filters, { signal }),
    staleTime: 60 * 1000,
  });
}

export function useDrillStats() {
  return useQuery({
    queryKey: ["drill-stats"] as const,
    queryFn: ({ signal }) => fetchDrillStats({ signal }),
    staleTime: 30 * 1000,
  });
}

export function useReviewQueue(limit = 10) {
  return useQuery({
    queryKey: ["drill-review-queue", limit] as const,
    queryFn: ({ signal }) => fetchReviewQueue(limit, { signal }),
    staleTime: 30 * 1000,
  });
}

export function useLeaderboard(limit = 20, skip = 0) {
  return useQuery({
    queryKey: ["drill-leaderboard", limit, skip] as const,
    queryFn: ({ signal }) => fetchLeaderboard(limit, skip, { signal }),
    staleTime: 60 * 1000,
  });
}

export function useGenerateDrills() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: GenerateDrillsParams) => generateDrills(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drills"] });
    },
  });
}

export function useSubmitDrillAnswer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: { questionId: string; answer: string; timeTakenMs?: number }) =>
      submitDrillAnswer(params.questionId, params.answer, params.timeTakenMs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drill-stats"] });
      queryClient.invalidateQueries({ queryKey: ["drill-review-queue"] });
    },
  });
}
