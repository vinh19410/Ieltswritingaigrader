import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Tabs, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/app/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/app/components/ui/avatar";
import { Button } from "@/app/components/ui/button";
import { Skeleton } from "@/app/components/ui/skeleton";
import { Trophy, TrendingUp, Activity, ChevronLeft, ChevronRight } from "lucide-react";
import { leaderboardQueryOptions } from "@/app/server-state-query-options";
import type { LeaderboardTab, LeaderboardPeriod, LeaderboardTask, LeaderboardEntry } from "@writebuddy/contracts";

export const Route = createFileRoute("/_app/leaderboard")({
  component: LeaderboardRoute,
});

const PAGE_SIZE = 20;

const TAB_CONFIG: { value: LeaderboardTab; icon: typeof Trophy }[] = [
  { value: "highest_band", icon: Trophy },
  { value: "most_improved", icon: TrendingUp },
  { value: "most_active", icon: Activity },
];

function LeaderboardRoute() {
  const { t } = useTranslation('common');
  const [tab, setTab] = useState<LeaderboardTab>("highest_band");
  const [period, setPeriod] = useState<LeaderboardPeriod>("monthly");
  const [task, setTask] = useState<LeaderboardTask>("all");
  const [page, setPage] = useState(0);

  const skip = page * PAGE_SIZE;
  const { data, isLoading, isError } = useQuery(leaderboardQueryOptions(tab, period, task, skip));

  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;

  function getValueLabel(tabValue: LeaderboardTab): string {
    switch (tabValue) {
      case "highest_band": return t('leaderboard.columns.band');
      case "most_improved": return t('leaderboard.columns.improvement');
      case "most_active": return t('leaderboard.columns.submissions');
    }
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <h2 className="text-2xl font-bold">{t('leaderboard.title')}</h2>

      <Tabs value={tab} onValueChange={(v) => { setTab(v as LeaderboardTab); setPage(0); }}>
        <TabsList className="grid w-full grid-cols-3">
          {TAB_CONFIG.map(({ value, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="flex items-center gap-1.5">
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{t(`leaderboard.tabs.${value}`)}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex gap-3">
        <Select value={period} onValueChange={(v) => { setPeriod(v as LeaderboardPeriod); setPage(0); }}>
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="weekly">{t('leaderboard.period.weekly')}</SelectItem>
            <SelectItem value="monthly">{t('leaderboard.period.monthly')}</SelectItem>
            <SelectItem value="all_time">{t('leaderboard.period.all_time')}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={task} onValueChange={(v) => { setTask(v as LeaderboardTask); setPage(0); }}>
          <SelectTrigger className="w-[120px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('leaderboard.task.all')}</SelectItem>
            <SelectItem value="task1">{t('leaderboard.task.task1')}</SelectItem>
            <SelectItem value="task2">{t('leaderboard.task.task2')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading && <LeaderboardSkeleton />}
      {isError && <p className="text-muted-foreground">{t('leaderboard.error')}</p>}
      {data && data.entries.length === 0 && <EmptyState />}
      {data && data.entries.length > 0 && (
        <>
          {/* Desktop table */}
          <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">{t('leaderboard.columns.rank')}</TableHead>
                  <TableHead>{t('leaderboard.columns.user')}</TableHead>
                  <TableHead className="text-right">{getValueLabel(tab)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.entries.map((entry) => (
                  <LeaderboardRowDesktop
                    key={entry.userId}
                    entry={entry}
                    isCurrentUser={entry.userId === data.currentUser?.userId}
                  />
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden space-y-2">
            {data.entries.map((entry) => (
              <LeaderboardCardMobile
                key={entry.userId}
                entry={entry}
                tab={tab}
                isCurrentUser={entry.userId === data.currentUser?.userId}
              />
            ))}
          </div>

          {/* Current user (if not in current page) */}
          {data.currentUser && !data.entries.find((e) => e.userId === data.currentUser?.userId) && (
            <div className="border rounded-lg p-3 bg-primary/5 border-l-2 border-l-primary">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-sm w-8">#{data.currentUser.rank}</span>
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={data.currentUser.avatarUrl ?? undefined} />
                    <AvatarFallback>{data.currentUser.displayName[0]}</AvatarFallback>
                  </Avatar>
                  <span className="font-medium text-sm">{data.currentUser.displayName} {t('leaderboard.you')}</span>
                </div>
                <div className="text-right text-sm">
                  <span className="font-semibold">{formatValue(data.currentUser.value, tab)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm text-muted-foreground">
                {t('pagination.page', { current: page + 1, total: totalPages })}
              </span>
              <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function LeaderboardRowDesktop({ entry, isCurrentUser }: { entry: LeaderboardEntry; isCurrentUser: boolean }) {
  const { t } = useTranslation('common');
  return (
    <TableRow className={isCurrentUser ? "bg-primary/5 border-l-2 border-l-primary" : ""}>
      <TableCell className="font-medium">{getRankDisplay(entry.rank)}</TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Avatar className="h-7 w-7">
            <AvatarImage src={entry.avatarUrl ?? undefined} />
            <AvatarFallback>{entry.displayName[0]}</AvatarFallback>
          </Avatar>
          <span className="text-sm">
            {entry.displayName}
            {isCurrentUser && <span className="text-muted-foreground ml-1">{t('leaderboard.you')}</span>}
          </span>
        </div>
      </TableCell>
      <TableCell className="text-right font-semibold">{entry.value}</TableCell>
    </TableRow>
  );
}

function LeaderboardCardMobile({ entry, tab, isCurrentUser }: { entry: LeaderboardEntry; tab: LeaderboardTab; isCurrentUser: boolean }) {
  const { t } = useTranslation('common');
  return (
    <div className={`flex items-center gap-3 p-3 border rounded-lg ${isCurrentUser ? "bg-primary/5 border-l-2 border-l-primary" : ""}`}>
      <span className="font-medium text-sm w-8">{getRankDisplay(entry.rank)}</span>
      <Avatar className="h-8 w-8">
        <AvatarImage src={entry.avatarUrl ?? undefined} />
        <AvatarFallback>{entry.displayName[0]}</AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">
          {entry.displayName}
          {isCurrentUser && <span className="text-muted-foreground ml-1">{t('leaderboard.you')}</span>}
        </p>
      </div>
      <span className="font-semibold text-sm">{formatValue(entry.value, tab)}</span>
    </div>
  );
}

function LeaderboardSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3">
          <Skeleton className="h-5 w-8" />
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-4 flex-1 max-w-[200px]" />
          <Skeleton className="h-4 w-12 ml-auto" />
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  const { t } = useTranslation('common');
  return (
    <div className="text-center py-12">
      <Trophy className="h-12 w-12 mx-auto text-muted-foreground/50 mb-4" />
      <p className="text-muted-foreground">{t('leaderboard.empty.title')}</p>
      <p className="text-sm text-muted-foreground mt-1">{t('leaderboard.empty.subtitle')}</p>
    </div>
  );
}

function getRankDisplay(rank: number): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return `#${rank}`;
}

function formatValue(value: number, tab: LeaderboardTab): string {
  if (value == null) return "–";
  if (tab === "highest_band") return value.toFixed(1);
  if (tab === "most_improved") return `+${value.toFixed(1)}`;
  return String(value);
}
