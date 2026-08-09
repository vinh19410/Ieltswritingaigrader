import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { triggerAdminCrawl } from "../api-client";
import { adminCrawlStatusQueryOptions } from "../server-state-query-options";

/**
 * Manual "Quét thủ công" trigger + status poll for `/admin/questions`.
 *
 * Invalidates `["admin", "questions"]` when `lastRun.finishedAt` changes
 * (not solely on the `running` true→false edge): a crawl that fails fast
 * (e.g. YouPass 403, `guardEmptyCrawl`) can flip `running` back to `false`
 * before the first poll (~4s) ever observes `true`, so that edge is not a
 * reliable signal. Comparing `finishedAt` catches both fast and slow runs.
 */
export function useAdminCrawl() {
  const queryClient = useQueryClient();
  const statusQuery = useQuery(adminCrawlStatusQueryOptions());
  const lastSeenFinishedAt = useRef<string | null>(null);

  useEffect(() => {
    const finishedAt = statusQuery.data?.lastRun?.finishedAt ?? null;
    if (!finishedAt) return;
    // First observation on mount: seed the ref without invalidating — the list
    // query already fetched fresh on its own mount, so a refetch here is redundant.
    if (lastSeenFinishedAt.current === null) {
      lastSeenFinishedAt.current = finishedAt;
      return;
    }
    if (finishedAt !== lastSeenFinishedAt.current) {
      lastSeenFinishedAt.current = finishedAt;
      void queryClient.invalidateQueries({ queryKey: ["admin", "questions"] });
    }
  }, [statusQuery.data?.lastRun?.finishedAt, queryClient]);

  const triggerMutation = useMutation({
    mutationFn: triggerAdminCrawl,
    onSuccess: (result) => {
      if (result.started) {
        toast.success("Đã bắt đầu quét…");
      } else {
        toast.info("Đang có một lượt quét chạy.");
      }
      void queryClient.invalidateQueries({ queryKey: ["admin", "crawl-status"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể bắt đầu quét");
    },
  });

  return {
    status: statusQuery.data,
    isStatusLoading: statusQuery.isLoading,
    triggerMutation,
  };
}
