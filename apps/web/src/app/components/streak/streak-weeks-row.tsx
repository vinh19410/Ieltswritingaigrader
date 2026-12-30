import { useTranslation } from "react-i18next";
import type { WritingStreakResponse } from "@writebuddy/contracts";
import { cn } from "../ui/utils";

/** "2026-12-28" as "28/12". The date is already the Vietnam one, so it is not read as a moment in time. */
function formatMonday(startDate: string): string {
  const [, month, day] = startDate.split("-").map(Number);
  return `${day}/${month}`;
}

/** The last weeks as flames, joined by a bar where one kept week follows another. */
export function StreakWeeksRow({ weeks, isLit }: { weeks: WritingStreakResponse["recentWeeks"]; isLit: boolean }) {
  const { t } = useTranslation("streak");

  return (
    <ol aria-label={t("weeks.label", { count: weeks.length })} className="grid auto-cols-fr grid-flow-col">
      {weeks.map(({ startDate, isDone }, index) => {
        const isThisWeek = index === weeks.length - 1;
        const date = formatMonday(startDate);
        const week = isThisWeek ? t("weeks.thisWeek") : t("weeks.from", { date });

        return (
          <li key={startDate} className="flex min-w-0 flex-col items-center gap-1.5">
            <span className="sr-only">{t(isDone ? "weeks.done" : "weeks.missed", { week })}</span>
            <span aria-hidden="true" className="relative flex w-full justify-center">
              {isDone && weeks[index - 1]?.isDone ? <Bar className="left-0" /> : null}
              {isDone && weeks[index + 1]?.isDone ? <Bar className="right-0" /> : null}
              <span
                className={cn(
                  "relative flex size-7 items-center justify-center rounded-full border-2 sm:size-9.5 sm:border-3",
                  isDone
                    ? "border-streak-flame bg-streak-flame text-streak-foreground"
                    : "border-dashed",
                  !isDone && (isThisWeek ? "border-streak-accent" : isLit ? "border-streak-ember-line" : "border-streak-night-line"),
                )}
              >
                {isDone ? <FlameShape className="h-3.5 sm:h-5" /> : null}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "text-center text-[0.6875rem] leading-tight tabular-nums sm:text-xs",
                isLit ? "text-streak-ember-soft" : "text-streak-night-soft",
                isThisWeek ? "font-extrabold" : "font-medium",
              )}
            >
              {isThisWeek ? week : date}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Bar({ className }: { className: string }) {
  return <span className={cn("absolute top-1/2 h-2 w-1/2 -translate-y-1/2 bg-streak-flame sm:h-2.5", className)} />;
}

function FlameShape({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 140" fill="currentColor" className={className}>
      <path d="M60 3 C66 24 97 36 105 70 C113 107 90 135 60 135 C30 135 7 107 15 70 C18 56 29 50 31 34 C40 39 45 47 46 54 C54 42 62 28 60 3 Z" />
    </svg>
  );
}
