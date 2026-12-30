import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { writingStreakQueryOptions } from "../../server-state-query-options";
import { MeoCam } from "../meo-cam";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { cn } from "../ui/utils";
import { getStreakCardCopy, getStreakDaysLeft } from "./streak-copy";
import { StreakWeeksRow } from "./streak-weeks-row";

/** Beside the number the text takes two lines, which read as "tuần" and "liên tiếp". */
const keepLastWordsTogether = (text: string) => text.replace(/ (\S+)$/, "\u00a0$1");

/**
 * Weeks in a row with an essay: night with the cat asleep until this week is kept, embers after.
 * It loads and fails on its own, so the question list below never waits for it.
 */
export function StreakCard({ onWrite }: { onWrite: () => void }) {
  const { t } = useTranslation(["streak", "shell"]);
  const { data: streak, isError, isFetching, refetch } = useQuery(writingStreakQueryOptions());

  if (!streak && isError) {
    return (
      <section
        aria-label={t("label")}
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border bg-card px-4 py-3 text-sm"
      >
        <p className="text-muted-foreground">{t("error")}</p>
        <Button type="button" variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          {t("shell:retry")}
        </Button>
      </section>
    );
  }

  if (!streak) {
    return (
      <section aria-label={t("label")} aria-busy="true">
        <span className="sr-only">{t("loading")}</span>
        <Skeleton className="h-95 rounded-3xl sm:h-89" />
      </section>
    );
  }

  const isLit = streak.isThisWeekDone;
  const daysLeft = getStreakDaysLeft(streak.weekEndsAt, Date.now());
  const isLastDay = daysLeft === 1 && streak.currentWeeks > 0;
  const unit = t("unit", { count: streak.currentWeeks });
  const { title, description } = getStreakCardCopy(t, streak, daysLeft);

  return (
    <section
      aria-label={t("label")}
      className={cn(
        "flex flex-col gap-6 overflow-hidden rounded-3xl px-5 py-6 text-streak-foreground sm:px-8 lg:px-10",
        isLit ? "bg-streak-ember" : "bg-streak-night",
      )}
    >
      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-x-9 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="relative -my-3 grid place-items-center sm:row-span-2">
          {isLit ? <StreakGlow /> : null}
          {isLit ? (
            <MeoCam pose="fire" size={240} decorative={false} title={t("kept.cat")} className="relative" />
          ) : isLastDay ? (
            <MeoCam pose="neutral" size={240} decorative={false} title={t("open.catWaiting")} className="relative" />
          ) : (
            <MeoCam pose="sleep" size={240} decorative={false} title={t("open.catAsleep")} className="relative" />
          )}
        </div>

        <p className="flex items-end gap-3 sm:self-end">
          <span
            className={cn(
              "text-8xl leading-[0.82] font-black tracking-tighter tabular-nums lg:text-9xl lg:leading-[0.82]",
              isLit && "text-streak-accent",
            )}
          >
            {streak.currentWeeks}
          </span>
          <span className="max-w-24 text-xl leading-tight font-extrabold">{keepLastWordsTogether(unit)}</span>
        </p>

        <div className="col-span-2 flex min-w-0 flex-col gap-3 sm:col-span-1 sm:self-start">
          <div>
            <h2 className="text-xl leading-snug font-bold text-balance">{title}</h2>
            <p className={cn("mt-1 text-[0.9375rem] text-balance", isLit ? "text-streak-ember-soft" : "text-streak-night-soft")}>
              {description}
            </p>
            {isLit ? null : <p className="text-sm text-balance text-streak-night-soft">{t("rule", streak.minWords)}</p>}
          </div>
          {isLit ? null : (
            <Button
              type="button"
              size="lg"
              onClick={onWrite}
              className="self-start bg-streak-accent text-streak-accent-foreground hover:bg-streak-accent/90 focus-visible:outline-streak-foreground"
            >
              {t("write")}
            </Button>
          )}
        </div>
      </div>

      <StreakWeeksRow weeks={streak.recentWeeks} isLit={isLit} />
    </section>
  );
}

/** Firelight behind the burning cat. */
export function StreakGlow() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 animate-streak-glow rounded-full bg-[radial-gradient(closest-side,var(--streak-glow),transparent)]"
    />
  );
}
