import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";
import {
  DEFAULT_REWRITE_OVERDUE_MS,
  REWRITE_PHASE_KEYS,
  useGradingProgressPhases,
} from "./use-grading-progress-phases";

export function RewriteProgressPanel({ isFetching }: { isFetching: boolean }) {
  const { t } = useTranslation("submission");
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const wasFetchingRef = useRef(false);

  useEffect(() => {
    if (isFetching && !wasFetchingRef.current) {
      setStartedAt(Date.now());
    }
    wasFetchingRef.current = isFetching;
  }, [isFetching]);

  const { progress, currentPhase, isOverdue, prefersReducedMotion } = useGradingProgressPhases({
    startedAt,
    phaseKeys: REWRITE_PHASE_KEYS,
    overdueAfterMs: DEFAULT_REWRITE_OVERDUE_MS,
  });

  const phaseText = isOverdue
    ? t("rewritePhases.overdue")
    : t(`rewritePhases.${currentPhase}`);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-brand-soft-border bg-brand-soft px-4 py-3.5 text-brand-soft-foreground">
      {/* Only the sentence is announced; the bar moves several times a second. */}
      <p role="status" className="text-sm leading-5.5 font-semibold">
        {phaseText}
      </p>
      <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-brand-soft-border">
        <div
          className={cn("h-full rounded-full bg-primary", !prefersReducedMotion && "transition-[width] duration-300 ease-out")}
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-[0.8125rem] leading-5">{t("estimateSeconds", { seconds: "45-60" })}</p>
    </div>
  );
}
