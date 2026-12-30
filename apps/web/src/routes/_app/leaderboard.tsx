import { useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Activity, ChevronLeft, ChevronRight, TrendingUp, Trophy } from "lucide-react";
import type { LeaderboardTab, LeaderboardPeriod, LeaderboardTask, LeaderboardEntry } from "@writebuddy/contracts";
import { EmptyState } from "@/app/components/empty-state";
import { ErrorState } from "@/app/components/error-state";
import { PageHeader } from "@/app/components/page-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/app/components/ui/avatar";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import { Skeleton } from "@/app/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/app/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import { cn } from "@/app/components/ui/utils";
import { isLeaderboardEnabled } from "@/app/leaderboard-flag";
import { leaderboardQueryOptions } from "@/app/server-state-query-options";

export const Route = createFileRoute("/_app/leaderboard")({
  // Saved links and return addresses may still lead here while the leaderboard is hidden.
  beforeLoad: () => {
    if (!isLeaderboardEnabled()) throw redirect({ to: "/questions", replace: true });
  },
  component: LeaderboardRoute,
});

const PAGE_SIZE = 20;

const TABS: { value: LeaderboardTab; icon: typeof Trophy; column: "band" | "improvement" | "submissions" }[] = [
  { value: "highest_band", icon: Trophy, column: "band" },
  { value: "most_improved", icon: TrendingUp, column: "improvement" },
  { value: "most_active", icon: Activity, column: "submissions" },
];
const PERIODS: LeaderboardPeriod[] = ["weekly", "monthly", "all_time"];
const TASKS: LeaderboardTask[] = ["all", "task1", "task2"];

function LeaderboardRoute() {
  const { t } = useTranslation(["progress", "common"]);
  const [tab, setTab] = useState<LeaderboardTab>("highest_band");
  const [period, setPeriod] = useState<LeaderboardPeriod>("monthly");
  const [task, setTask] = useState<LeaderboardTask>("all");
  const [page, setPage] = useState(0);

  const { data, isError, isFetching, refetch } = useQuery(
    leaderboardQueryOptions(tab, period, task, page * PAGE_SIZE),
  );
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <PageHeader title={t("common:leaderboard.title")} description={t("leaderboard.description")} />

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as LeaderboardTab);
          setPage(0);
        }}
        className="gap-4"
      >
        <TabsList className="w-full">
          {TABS.map(({ value, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="px-1.5 text-xs whitespace-normal sm:px-3.5 sm:text-sm">
              <Icon aria-hidden="true" className="hidden sm:block" />
              {t(`common:leaderboard.tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="grid grid-cols-2 gap-3 sm:flex">
          <Select
            value={period}
            onValueChange={(value) => {
              setPeriod(value as LeaderboardPeriod);
              setPage(0);
            }}
          >
            <SelectTrigger aria-label={t("leaderboard.period")} className="w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`common:leaderboard.period.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={task}
            onValueChange={(value) => {
              setTask(value as LeaderboardTask);
              setPage(0);
            }}
          >
            <SelectTrigger aria-label={t("leaderboard.task")} className="w-full sm:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASKS.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`common:leaderboard.task.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <TabsContent value={tab} className="space-y-4">
          {data ? (
            <>
              <LeaderboardEntries entries={data.entries} currentUser={data.currentUser} tab={tab} />
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page === 0}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft aria-hidden="true" />
                    {t("common:pagination.previous")}
                  </Button>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {t("common:pagination.page", { current: page + 1, total: totalPages })}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPage(page + 1)}
                  >
                    {t("common:pagination.next")}
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              )}
            </>
          ) : isError ? (
            <ErrorState
              title={t("common:leaderboard.error")}
              description={t("leaderboard.errorDesc")}
              onRetry={() => void refetch()}
              isRetrying={isFetching}
            />
          ) : (
            <LeaderboardSkeleton />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** One page of the ranking: a table from tablet width up, cards on a phone. */
function LeaderboardEntries({
  entries,
  currentUser,
  tab,
}: {
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry | null;
  tab: LeaderboardTab;
}) {
  const { t } = useTranslation(["progress", "common"]);
  const column = TABS.find(({ value }) => value === tab)?.column ?? "band";
  const isOnThisPage = entries.some((entry) => entry.userId === currentUser?.userId);

  return (
    <>
      {entries.length === 0 ? (
        <EmptyState
          title={t("common:leaderboard.empty.title")}
          description={t("common:leaderboard.empty.subtitle")}
          action={
            <Button asChild>
              <Link to="/questions">{t("leaderboard.emptyAction")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border bg-card shadow-xs sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20 pl-4">{t("common:leaderboard.columns.rank")}</TableHead>
                  <TableHead>{t("common:leaderboard.columns.user")}</TableHead>
                  <TableHead className="pr-4 text-right">{t(`common:leaderboard.columns.${column}`)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => {
                  const isYou = entry.userId === currentUser?.userId;
                  return (
                    <TableRow key={entry.userId} className={isYou ? "bg-brand-soft hover:bg-brand-soft" : undefined}>
                      <TableCell className="pl-4">
                        <Rank rank={entry.rank} />
                      </TableCell>
                      <TableCell>
                        <Learner entry={entry} isYou={isYou} />
                      </TableCell>
                      <TableCell className="pr-4 text-right font-bold tabular-nums">
                        {formatLeaderboardValue(entry.value, tab)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <ol className="space-y-2 sm:hidden">
            {entries.map((entry) => (
              <li key={entry.userId}>
                <EntryCard entry={entry} tab={tab} isYou={entry.userId === currentUser?.userId} />
              </li>
            ))}
          </ol>
        </>
      )}

      {currentUser && !isOnThisPage ? (
        <section aria-label={t("leaderboard.yourRank")} className="space-y-2">
          <h2 className="text-sm font-semibold">{t("leaderboard.yourRank")}</h2>
          <EntryCard entry={currentUser} tab={tab} isYou />
        </section>
      ) : null}
    </>
  );
}

function EntryCard({ entry, tab, isYou }: { entry: LeaderboardEntry; tab: LeaderboardTab; isYou: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border px-3.5 py-3 shadow-xs",
        isYou ? "border-brand-soft-border bg-brand-soft" : "bg-card",
      )}
    >
      <Rank rank={entry.rank} />
      <div className="min-w-0 flex-1">
        <Learner entry={entry} isYou={isYou} />
      </div>
      <span className="font-bold tabular-nums">{formatLeaderboardValue(entry.value, tab)}</span>
    </div>
  );
}

function Learner({ entry, isYou }: { entry: LeaderboardEntry; isYou: boolean }) {
  const { t } = useTranslation("progress");
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar className="size-8">
        <AvatarImage src={entry.avatarUrl ?? undefined} alt="" />
        <AvatarFallback aria-hidden="true" className="text-xs font-semibold uppercase">
          {entry.displayName.charAt(0)}
        </AvatarFallback>
      </Avatar>
      <span className="min-w-0 truncate text-sm font-medium">{entry.displayName}</span>
      {isYou ? <Badge variant="brand">{t("leaderboard.you")}</Badge> : null}
    </div>
  );
}

/** Always a number; the first three also get a highlighted circle. */
function Rank({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-1.5 text-sm font-bold tabular-nums",
        rank <= 3
          ? "border border-warning-soft-border bg-warning-soft text-warning-soft-foreground"
          : "text-muted-foreground",
      )}
    >
      {rank}
    </span>
  );
}

function LeaderboardSkeleton() {
  const { t } = useTranslation("progress");
  return (
    <div aria-busy="true" className="space-y-2">
      <span className="sr-only">{t("leaderboard.loading")}</span>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-14 rounded-xl" />
      ))}
    </div>
  );
}

function formatLeaderboardValue(value: number | null | undefined, tab: LeaderboardTab): string {
  if (value == null) return "–";
  if (tab === "highest_band") return value.toFixed(1);
  if (tab === "most_improved") return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
  return String(value);
}
