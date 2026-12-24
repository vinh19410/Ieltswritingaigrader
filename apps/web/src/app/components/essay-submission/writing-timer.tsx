import { useEffect, useState } from "react";
import { Clock, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WritingTaskType } from "../writing-questions";
import { cn } from "../ui/utils";

const TASK_COUNTDOWN_SECONDS = {
  task1: 20 * 60,
  task2: 40 * 60,
} satisfies Record<WritingTaskType, number>;

const WARNING_THRESHOLD_SECONDS = 5 * 60;
const LAST_MINUTE_SECONDS = 60;

/** What to say about the time left. Changes three times per countdown, so it is safe in a live region. */
export function getTimerNoticeKey(remainingSeconds: number): string | null {
  if (remainingSeconds <= 0) return "submission:timer.expired";
  if (remainingSeconds <= LAST_MINUTE_SECONDS) return "studio:timer.lastMinute";
  if (remainingSeconds <= WARNING_THRESHOLD_SECONDS) return "submission:timer.finalFiveMinutes";
  return null;
}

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
  const { t } = useTranslation(["submission", "studio"]);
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

  const noticeKey = getTimerNoticeKey(remainingSeconds);
  const notice = noticeKey === null ? null : t(noticeKey);
  const Icon = notice === null ? Clock : TriangleAlert;

  return (
    <>
      <div
        role="timer"
        aria-label={t("studio:timer.label")}
        className={cn(
          "flex h-9 min-w-0 items-center gap-2 rounded-md border px-2.5",
          notice === null
            ? "bg-card text-muted-foreground"
            : "border-danger-soft-border bg-danger-soft text-danger-soft-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className={cn("text-sm font-semibold tabular-nums", notice === null && "text-foreground")}>
          {formatTime(remainingSeconds)}
        </span>
        {notice !== null && <span className="min-w-0 truncate text-xs font-medium">{notice}</span>}
      </div>
      {/* Always mounted: screen readers miss a live region that arrives with its text. */}
      <span role="status" className="sr-only">
        {notice}
      </span>
    </>
  );
}
