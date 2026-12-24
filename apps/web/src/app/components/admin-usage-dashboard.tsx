import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { fetchAdminUsageStats } from "../api-client";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";

function dayStartIso(dateYmd: string): string | undefined {
  if (!dateYmd) return undefined;
  return new Date(`${dateYmd}T00:00:00.000`).toISOString();
}

function dayEndIso(dateYmd: string): string | undefined {
  if (!dateYmd) return undefined;
  return new Date(`${dateYmd}T23:59:59.999`).toISOString();
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

export function AdminUsageDashboard() {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [model, setModel] = useState("");
  const [applied, setApplied] = useState({ from: "", to: "", model: "" });

  const params = useMemo(
    () => ({
      from: dayStartIso(applied.from),
      to: dayEndIso(applied.to),
      model: applied.model.trim() || undefined,
    }),
    [applied],
  );

  const statsQuery = useQuery({
    queryKey: ["admin", "usage-stats", params] as const,
    queryFn: ({ signal }) => fetchAdminUsageStats(params, { signal }),
    retry: false,
  });

  const totals = statsQuery.data?.totals;
  const stats = statsQuery.data?.stats ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Usage / Cost</h1>
        <p className="text-sm text-muted-foreground">
          AI call volume, tokens, and estimated USD by day × model.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="admin-usage-from">From</Label>
            <Input
              id="admin-usage-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-usage-to">To</Label>
            <Input
              id="admin-usage-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <div className="min-w-[12rem] flex-1 space-y-1.5">
            <Label htmlFor="admin-usage-model">Model</Label>
            <Input
              id="admin-usage-model"
              placeholder="e.g. gpt-4o-mini"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </div>
          <Button
            type="button"
            onClick={() => setApplied({ from: fromDate, to: toDate, model })}
          >
            Apply
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Calls
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {totals?.callCount ?? "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total tokens
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {totals?.totalTokens?.toLocaleString() ?? "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Est. cost (USD)
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            {totals ? formatUsd(totals.estimatedCostUsd) : "—"}
          </CardContent>
        </Card>
      </div>

      {statsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading usage stats…</p>
      ) : null}
      {statsQuery.isError ? (
        <p className="text-sm text-destructive">
          Failed to load usage stats.{" "}
          {statsQuery.error instanceof Error ? statsQuery.error.message : null}
        </p>
      ) : null}

      {!statsQuery.isLoading && !statsQuery.isError ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Daily breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.length === 0 ? (
              <p className="text-sm text-muted-foreground">No rows for this filter.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Calls</TableHead>
                    <TableHead className="text-right">Prompt</TableHead>
                    <TableHead className="text-right">Completion</TableHead>
                    <TableHead className="text-right">Total tokens</TableHead>
                    <TableHead className="text-right">Est. USD</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.map((row) => (
                    <TableRow key={`${row.date}-${row.model}`}>
                      <TableCell>{row.date}</TableCell>
                      <TableCell className="font-mono text-xs">{row.model}</TableCell>
                      <TableCell className="text-right">{row.callCount}</TableCell>
                      <TableCell className="text-right">
                        {row.promptTokens.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.completionTokens.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {row.totalTokens.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatUsd(row.estimatedCostUsd)}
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
