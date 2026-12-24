import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";
import {
  DEFAULT_GRADING_OVERDUE_MS,
  GRADING_PHASE_KEYS,
  useGradingProgressPhases,
} from "./use-grading-progress-phases";

export type GradingInProgressOverlayProps = {
  /** When true, covers the full viewport. Default covers the positioned parent. */
  fullPage?: boolean;
  className?: string;
};

/** Pure class helper so positioning modes are unit-testable without React DOM. */
export function getGradingInProgressOverlayPositionClass(fullPage = false): string {
  return fullPage
    ? "fixed inset-0 z-50 flex items-center justify-center bg-background/50 p-4 backdrop-blur-[1px]"
    : "absolute inset-0 z-50 flex items-center justify-center bg-background/50 p-4 backdrop-blur-[1px]";
}

/**
 * Shared grading loading overlay.
 * Pointer-blocking only (matches historical EssaySubmission behavior); no focus trap.
 */
export function GradingInProgressOverlay({
  fullPage = false,
  className,
}: GradingInProgressOverlayProps) {
  const { t } = useTranslation("submission");
  const [startedAt] = useState(() => Date.now());
  const { progress, currentPhase, isOverdue, prefersReducedMotion } = useGradingProgressPhases({
    startedAt,
    phaseKeys: GRADING_PHASE_KEYS,
    overdueAfterMs: DEFAULT_GRADING_OVERDUE_MS,
  });

  const phaseText = isOverdue
    ? t("gradingPhases.overdue")
    : t(`gradingPhases.${currentPhase}`);

  return (
    <div className={cn(getGradingInProgressOverlayPositionClass(fullPage), className)}>
      <div
        aria-live="polite"
        role="status"
        className="flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border bg-card p-6 text-center text-card-foreground shadow-lg"
      >
        <p className="text-sm font-semibold text-foreground">{phaseText}</p>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              "h-full rounded-full bg-primary",
              !prefersReducedMotion && "transition-[width] duration-300 ease-out",
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("estimateSeconds", { seconds: 30 })}
        </p>
        <p className="sr-only">{t("gradingInProgressHint")}</p>
      </div>
    </div>
  );
}
