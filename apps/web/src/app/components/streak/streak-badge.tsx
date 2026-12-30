import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { writingStreakQueryOptions } from "../../server-state-query-options";
import { cn } from "../ui/utils";

function SmallFlame({ size, className }: { size: number; className?: string }) {
  return <img src="/mascot/meo-cam-flame-still.webp" alt="" width={size} height={size} className={className} />;
}

/** The streak next to the logo: a flame that is lit once this week is kept. Nothing before the first kept week. */
export function StreakChip({ className }: { className?: string }) {
  const { t } = useTranslation("streak");
  const { data: streak } = useQuery(writingStreakQueryOptions());

  if (!streak || streak.longestWeeks === 0) return null;

  const { currentWeeks, isThisWeekDone } = streak;
  const label = t(isThisWeekDone ? "badgeDone" : "badgeOpen", { count: currentWeeks });
  return (
    <p
      title={label}
      className={cn(
        "flex shrink-0 items-center text-lg leading-none font-extrabold",
        isThisWeekDone ? "text-mascot-soft-foreground" : "text-muted-foreground",
        className,
      )}
    >
      <SmallFlame size={26} className={cn("-mt-1", !isThisWeekDone && "opacity-55 grayscale")} />
      <span aria-hidden="true" className="tabular-nums">{currentWeeks}</span>
      <span className="sr-only">{label}</span>
    </p>
  );
}

/** The streak above a result, for the week that is kept. */
export function StreakPill({ weeks }: { weeks: number }) {
  const { t } = useTranslation("streak");

  return (
    <p className="flex w-fit shrink-0 items-center gap-0.5 rounded-full bg-streak-ember py-1.5 pr-4 pl-2 text-sm font-extrabold text-streak-accent">
      <SmallFlame size={26} className="-my-1 -mt-2" />
      {t("badge", { count: weeks })}
    </p>
  );
}
