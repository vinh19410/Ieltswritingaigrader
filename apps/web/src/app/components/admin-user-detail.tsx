import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import {
  adminUserQueryOptions,
  adminUserSubmissionsQueryOptions,
} from "../server-state-query-options";
import { SubmissionHistoryList } from "./submission-history-list";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";

interface AdminUserDetailProps {
  userId: string;
}

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function AdminUserDetail({ userId }: AdminUserDetailProps) {
  const [page, setPage] = useState(1);
  const limit = 10;

  const userQuery = useQuery(adminUserQueryOptions(userId));
  const submissionsQuery = useQuery(adminUserSubmissionsQueryOptions(userId, page, limit));
  const user = userQuery.data;

  return (
    <div className="space-y-6">
      <Link to="/admin/users">
        <Button variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Users
        </Button>
      </Link>

      {userQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading user…</p>
      ) : null}
      {userQuery.isError ? (
        <p className="text-sm text-destructive">
          Failed to load user.{" "}
          {userQuery.error instanceof Error ? userQuery.error.message : null}
        </p>
      ) : null}

      {user ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold truncate">{user.displayName}</h2>
              <p className="text-sm text-muted-foreground">{user.email ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{user.userId}</p>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Plan</div>
                <div className="font-medium">{user.plan.tier}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Overall band</div>
                <div className="font-medium">
                  {user.overallBand != null ? user.overallBand : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Last graded</div>
                <div className="font-medium">{formatWhen(user.lastGradedAt)}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Submission history</h3>
        {submissionsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading submissions…</p>
        ) : null}
        {submissionsQuery.isError ? (
          <p className="text-sm text-destructive">Failed to load submissions.</p>
        ) : null}
        {submissionsQuery.data ? (
          submissionsQuery.data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No submissions yet.</p>
          ) : (
            <SubmissionHistoryList
              data={submissionsQuery.data}
              onPageChange={setPage}
              renderItemLink={(item, content) => (
                <Link
                  to="/admin/users/$userId/submissions/$submissionId"
                  params={{ userId, submissionId: item.id }}
                  className="block"
                >
                  {content}
                </Link>
              )}
            />
          )
        ) : null}
      </div>
    </div>
  );
}
