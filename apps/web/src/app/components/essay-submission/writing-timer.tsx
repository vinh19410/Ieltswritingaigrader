import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { WritingTaskType } from "../writing-questions";
import { cn } from "../ui/utils";

const TASK_COUNTDOWN_SECONDS = {
  task1: 20 * 60,
  task2: 40 * 60,
} satisfies Record<WritingTaskType, number>;

const WARNING_THRESHOLD_SECONDS = 5 * 60;

interface WritingTimerProps {
  taskType: WritingTaskType;
  resetKey: string;
  onTimeUp: () => void;
}

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function WritingTimer({ taskType, resetKey, onTimeUp }: WritingTimerProps) {
  const { t } = useTranslation("submission");
  const durationSeconds = TASK_COUNTDOWN_SECONDS[taskType];
  const [remainingSeconds, setRemainingSeconds] = useState(durationSeconds);
  const [didFireTimeUp, setDidFireTimeUp] = useState(false);

  useEffect(() => {
    setRemainingSeconds(durationSeconds);
    setDidFireTimeUp(false);
  }, [durationSeconds, resetKey]);

  useEffect(() => {
    if (remainingSeconds <= 0) return;

    const intervalId = window.setInterval(() => {
      setRemainingSeconds((seconds) => Math.max(seconds - 1, 0));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [remainingSeconds]);

  useEffect(() => {
    if (remainingSeconds !== 0 || didFireTimeUp) return;

    setDidFireTimeUp(true);
    onTimeUp();
  }, [didFireTimeUp, onTimeUp, remainingSeconds]);

  const isExpired = remainingSeconds === 0;
  const isWarning = remainingSeconds <= WARNING_THRESHOLD_SECONDS && !isExpired;
  const statusText = isExpired ? t("timer.expired") : isWarning ? t("timer.finalFiveMinutes") : t("timer.taskTime");

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 rounded-md px-2 py-1",
        isWarning && "bg-destructive/10 text-destructive motion-safe:animate-pulse",
        isExpired && "bg-destructive/10 text-destructive",
      )}
      // role=timer is implicitly aria-live=off, so screen readers aren't spammed every second;
      // the status label below announces the warning/expired transitions instead.
      role="timer"
      aria-label={`${statusText}: ${formatTime(remainingSeconds)}`}
      data-testid="writing-timer"
      data-remaining-seconds={remainingSeconds}
      data-duration-seconds={durationSeconds}
      data-agent-state={isExpired ? "expired" : isWarning ? "warning" : "running"}
    >
      <span
        className={cn(
          "font-mono text-sm font-semibold tabular-nums",
          !isWarning && !isExpired && "text-foreground",
        )}
      >
        {formatTime(remainingSeconds)}
      </span>
      <span
        className={cn(
          "min-w-0 truncate text-xs font-medium",
          !isWarning && !isExpired && "text-muted-foreground",
        )}
        aria-live="polite"
      >
        {statusText}
      </span>
    </div>
  );
}
