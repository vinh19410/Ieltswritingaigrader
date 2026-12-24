import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";

const WARNING_THRESHOLD_SECONDS = 5 * 60;
const LAST_MINUTE_SECONDS = 60;

/** Changes three times per session, so it is safe in a live region. */
function getTimerNoticeKey(remainingSeconds: number) {
  if (remainingSeconds <= 0) return "exam:timer.expired" as const;
  if (remainingSeconds <= LAST_MINUTE_SECONDS) return "exam:timer.lastMinute" as const;
  if (remainingSeconds <= WARNING_THRESHOLD_SECONDS) return "exam:timer.fiveMinutes" as const;
  return null;
}

interface FullTestCountdownTimerProps {
  totalSeconds: number;
  initialSeconds?: number;
  onTimeUp: () => void;
  onTick?: (remainingSeconds: number) => void;
}

function clampSeconds(value: number, totalSeconds: number): number {
  return Math.min(totalSeconds, Math.max(0, value));
}

function formatTimer(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

export function FullTestCountdownTimer({
  totalSeconds,
  initialSeconds = totalSeconds,
  onTimeUp,
  onTick,
}: FullTestCountdownTimerProps) {
  const { t } = useTranslation("exam");
  const didFireTimeUpRef = useRef(false);
  const [remainingSeconds, setRemainingSeconds] = useState(() => clampSeconds(initialSeconds, totalSeconds));

  useEffect(() => {
    setRemainingSeconds(clampSeconds(initialSeconds, totalSeconds));
    didFireTimeUpRef.current = false;
  }, [initialSeconds, totalSeconds]);

  useEffect(() => {
    onTick?.(remainingSeconds);
    if (remainingSeconds <= 0 && !didFireTimeUpRef.current) {
      didFireTimeUpRef.current = true;
      onTimeUp();
    }
  }, [onTick, onTimeUp, remainingSeconds]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setRemainingSeconds((current) => clampSeconds(current - 1, totalSeconds));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [totalSeconds]);

  const label = useMemo(() => formatTimer(remainingSeconds), [remainingSeconds]);

  const noticeKey = getTimerNoticeKey(remainingSeconds);
  const notice = noticeKey === null ? null : t(noticeKey);
  const Icon = notice === null ? Clock : TriangleAlert;

  return (
    <div className="flex min-w-0 items-center">
      <div
        role="timer"
        aria-label={t("exam:timer.label")}
        className={cn(
          "flex h-10 min-w-0 items-center gap-2 rounded-md border px-3",
          notice === null
            ? "bg-card text-muted-foreground"
            : "border-danger-soft-border bg-danger-soft text-danger-soft-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className={cn("text-base font-bold tabular-nums", notice === null && "text-foreground")}>
          {label}
        </span>
        {notice !== null && <span className="min-w-0 truncate text-xs font-medium">{notice}</span>}
      </div>
      {/* Always mounted: screen readers miss a live region that arrives with its text. No status
          role, because the grading overlay owns the only status on screen while submitting. */}
      <span aria-live="polite" className="sr-only">
        {notice}
      </span>
    </div>
  );
}
