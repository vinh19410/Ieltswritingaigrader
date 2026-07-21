import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { cn } from "./ui/utils";

export type GradingInProgressOverlayProps = {
  /** When true, covers the full viewport. Default covers the positioned parent. */
  fullPage?: boolean;
  className?: string;
};

/** Pure class helper so positioning modes are unit-testable without React DOM. */
export function getGradingInProgressOverlayPositionClass(fullPage = false): string {
  return fullPage
    ? "fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-[2px]"
    : "absolute inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-[2px]";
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

  return (
    <div className={cn(getGradingInProgressOverlayPositionClass(fullPage), className)}>
      <div
        aria-live="polite"
        role="status"
        className="flex max-w-sm flex-col items-center gap-2 px-6 text-center"
      >
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">{t("gradingInProgress")}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{t("gradingInProgressHint")}</p>
      </div>
    </div>
  );
}
