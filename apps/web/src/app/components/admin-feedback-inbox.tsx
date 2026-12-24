import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { AdminFeedbackItem } from "@writebuddy/contracts";
import { ApiHttpError, fetchAdminFeedback, updateAdminFeedbackStatus } from "../api-client";
import { AdminFeedbackDetailDialog } from "./admin-feedback-detail-dialog";
import { AdminFeedbackInboxRow } from "./admin-feedback-inbox-row";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

type StatusFilter = "all" | "pending" | "processed";

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function AdminFeedbackInbox() {
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detail, setDetail] = useState<AdminFeedbackItem | null>(null);
  const limit = 20;
  const queryClient = useQueryClient();

  const status = statusFilter === "all" ? undefined : statusFilter;
  const listQuery = useQuery({
    queryKey: ["admin", "feedback", { page, limit, status }] as const,
    queryFn: ({ signal }) => fetchAdminFeedback({ page, limit, status }, { signal }),
    retry: false,
  });

  const data = listQuery.data;
  const totalPages = data?.totalPages ?? 0;

  // A toggle can push the last row of the last page out of a filtered list;
  // without this clamp the inbox would sit on an empty out-of-range page.
  useEffect(() => {
    if (data && data.totalPages > 0 && page > data.totalPages) {
      setPage(data.totalPages);
    }
  }, [data, page]);

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "pending" | "processed" }) =>
      updateAdminFeedbackStatus(id, status),
    onSuccess: (updated) => {
      setDetail((prev) => (prev?.id === updated.id ? updated : prev));
      void queryClient.invalidateQueries({ queryKey: ["admin", "feedback"] });
    },
    onError: (err) => {
      const httpStatus = err instanceof ApiHttpError ? err.status : undefined;
      toast.error(
        httpStatus === 404
          ? "Không tìm thấy feedback (có thể đã bị xóa)."
          : httpStatus === 403
            ? "Bạn không có quyền admin."
            : "Cập nhật trạng thái thất bại",
      );
      void queryClient.invalidateQueries({ queryKey: ["admin", "feedback"] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Feedback inbox</h1>
        <p className="text-sm text-muted-foreground">
          Product feedback submitted via the Góp ý button. Messages are plain text only.
        </p>
      </div>

      {/* Outside the data-gated Card: changing the filter swaps the query key and
          unmounts anything rendered only when data exists. */}
      <Select
        value={statusFilter}
        onValueChange={(value) => {
          setStatusFilter(value as StatusFilter);
          setPage(1);
        }}
      >
        <SelectTrigger size="sm" className="w-36">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All</SelectItem>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="processed">Processed</SelectItem>
        </SelectContent>
      </Select>

      {listQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading feedback…</p>
      ) : null}
      {listQuery.isError ? (
        <p className="text-sm text-destructive">
          Failed to load feedback.{" "}
          {listQuery.error instanceof Error ? listQuery.error.message : null}
        </p>
      ) : null}

      {data ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <CardTitle className="text-base">
              {data.total} total · page {data.page}
              {totalPages > 0 ? ` / ${totalPages}` : ""}
            </CardTitle>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || listQuery.isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={totalPages === 0 || page >= totalPages || listQuery.isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {data.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {statusFilter === "all" ? "No feedback yet." : "No feedback matches this filter."}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Context</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((item) => (
                    <AdminFeedbackInboxRow
                      key={item.id}
                      item={item}
                      when={formatWhen(item.createdAt)}
                      statusMutation={statusMutation}
                      onShowDetails={setDetail}
                    />
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      {detail ? (
        <AdminFeedbackDetailDialog
          item={detail}
          open={detail !== null}
          onOpenChange={(open) => {
            if (!open) setDetail(null);
          }}
          statusMutation={statusMutation}
        />
      ) : null}
    </div>
  );
}
