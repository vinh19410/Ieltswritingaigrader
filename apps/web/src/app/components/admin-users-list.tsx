import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import type { AdminUsersListQuery } from "@writebuddy/contracts";
import { fetchAdminUsers } from "../api-client";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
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
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

type SortKey = AdminUsersListQuery["sort"];

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function truncateId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 6)}…${id.slice(-4)}`;
}

export function AdminUsersList() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [qDraft, setQDraft] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("createdAt");
  const limit = 20;

  const listQuery = useQuery({
    queryKey: ["admin", "users", { page, limit, q, sort }] as const,
    queryFn: ({ signal }) =>
      fetchAdminUsers({ page, limit, q: q || undefined, sort }, { signal }),
    retry: false,
  });

  const data = listQuery.data;
  const totalPages = data?.totalPages ?? 0;
  const universeLabel =
    data?.universe === "graded" ? "Users with grades" : "All accounts";

  const applySearch = () => {
    setPage(1);
    setQ(qDraft.trim());
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Users</h2>
        <p className="text-sm text-muted-foreground">
          Registered accounts with plan and latest graded overall band. Sort by band or
          last graded switches to the graded-user universe.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[14rem] flex-1 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="admin-users-q">
            Search
          </label>
          <Input
            id="admin-users-q"
            value={qDraft}
            placeholder="Email or name"
            onChange={(e) => setQDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") applySearch();
            }}
          />
        </div>
        <Button type="button" variant="secondary" onClick={applySearch}>
          Search
        </Button>
        <div className="w-[12rem] space-y-1">
          <label className="text-xs font-medium text-muted-foreground">Sort</label>
          <Select
            value={sort}
            onValueChange={(value) => {
              setSort(value as SortKey);
              setPage(1);
            }}
          >
            <SelectTrigger size="sm" className="w-full">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="createdAt">Created</SelectItem>
              <SelectItem value="lastGradedAt">Last graded</SelectItem>
              <SelectItem value="overallBand">Overall band</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {listQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading users…</p>
      ) : null}
      {listQuery.isError ? (
        <p className="text-sm text-destructive">
          Failed to load users.{" "}
          {listQuery.error instanceof Error ? listQuery.error.message : null}
        </p>
      ) : null}

      {data ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <CardTitle className="text-base">
              {universeLabel} · {data.total} total · page {data.page}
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
              <p className="text-sm text-muted-foreground">No users match this query.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Overall</TableHead>
                    <TableHead>Last graded</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((item) => (
                    <TableRow
                      key={item.userId}
                      className="cursor-pointer"
                      onClick={() => {
                        void navigate({
                          to: "/admin/users/$userId",
                          params: { userId: item.userId },
                        });
                      }}
                    >
                      <TableCell>
                        <Link
                          to="/admin/users/$userId"
                          params={{ userId: item.userId }}
                          className="block font-medium hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.displayName}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {truncateId(item.userId)}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">{item.email ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{item.plan.tier}</div>
                        <div className="text-muted-foreground">
                          {item.plan.status ?? "—"}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {item.overallBand != null ? item.overallBand : "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatWhen(item.lastGradedAt)}
                      </TableCell>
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
