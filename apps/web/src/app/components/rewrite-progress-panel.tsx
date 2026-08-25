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
    <div className="flex flex-col gap-3" role="status" aria-live="polite">
      <p className="text-sm font-medium text-foreground">{phaseText}</p>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-primary/20">
        <div
          className={cn("h-full bg-primary", !prefersReducedMotion && "transition-[width] duration-300 ease-out")}
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-sm text-muted-foreground">{t("estimateSeconds", { seconds: "45-60" })}</p>
    </div>
  );
}
