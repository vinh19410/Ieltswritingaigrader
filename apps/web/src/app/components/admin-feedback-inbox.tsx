import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { fetchAdminFeedback } from "../api-client";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function AdminFeedbackInbox() {
  const [page, setPage] = useState(1);
  const limit = 20;

  const listQuery = useQuery({
    queryKey: ["admin", "feedback", { page, limit }] as const,
    queryFn: ({ signal }) => fetchAdminFeedback({ page, limit }, { signal }),
    retry: false,
  });

  const data = listQuery.data;
  const totalPages = data?.totalPages ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Feedback inbox</h2>
        <p className="text-sm text-muted-foreground">
          Product feedback submitted via the Góp ý FAB. Messages are plain text only.
        </p>
      </div>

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
              <p className="text-sm text-muted-foreground">No feedback yet.</p>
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
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatWhen(item.createdAt)}
                      </TableCell>
                      <TableCell className="text-xs font-medium">{item.type}</TableCell>
                      <TableCell className="max-w-md">
                        {/* Plain text only — never HTML for stored user messages. */}
                        <p className="whitespace-pre-wrap break-words text-sm">
                          {item.message}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.allowContact ? "yes" : "no"}
                      </TableCell>
                      <TableCell className="max-w-[12rem] text-xs text-muted-foreground">
                        <div className="space-y-0.5">
                          {item.context.path ? <div>{item.context.path}</div> : null}
                          {item.context.locale ? <div>{item.context.locale}</div> : null}
                          {item.context.appVersion ? (
                            <div>v{item.context.appVersion}</div>
                          ) : null}
                          {!item.context.path &&
                          !item.context.locale &&
                          !item.context.appVersion
                            ? "—"
                            : null}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{item.userId}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
