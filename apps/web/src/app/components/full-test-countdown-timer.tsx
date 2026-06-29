import { useEffect, useMemo, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";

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
  const { t } = useTranslation("common");
  const didFireTimeUpRef = useRef(false);
  const [remainingSeconds, setRemainingSeconds] = useState(() => clampSeconds(initialSeconds, totalSeconds));
  const isWarning = remainingSeconds <= 300;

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

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border bg-card px-3 py-2 font-semibold tabular-nums",
        isWarning && "border-destructive/50 bg-destructive/5 text-destructive"
      )}
    >
      <Clock className="size-4" />
      <span>{label}</span>
      {isWarning && remainingSeconds > 0 && (
        <span className="hidden text-xs font-medium sm:inline">{t("fullTest.session.timeWarning")}</span>
      )}
    </div>
  );
}
