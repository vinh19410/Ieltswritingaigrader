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
    ? "fixed inset-0 z-50 flex items-center justify-center bg-background/40 backdrop-blur-sm"
    : "absolute inset-0 z-50 flex items-center justify-center bg-background/40 backdrop-blur-sm";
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
  const roundedProgress = Math.round(progress);

  return (
    <div
      className={cn(getGradingInProgressOverlayPositionClass(fullPage), className)}
      data-testid="grading-overlay"
      data-agent-state={isOverdue ? "overdue" : "grading"}
      data-grading-phase={currentPhase}
      data-progress={roundedProgress}
    >
      <div
        aria-live="polite"
        role="status"
        className="flex w-full max-w-sm flex-col items-center gap-3 px-6 text-center"
      >
        <p className="text-sm font-medium text-foreground" id="grading-overlay-phase">{phaseText}</p>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-primary/20"
          role="progressbar"
          aria-labelledby="grading-overlay-phase"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={roundedProgress}
        >
          <div
            className={cn(
              "h-full bg-primary",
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
