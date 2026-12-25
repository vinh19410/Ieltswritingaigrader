import { useState, useEffect } from "react";
import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";

interface CheckoutCountdownTimerProps {
  expiresAt: string;
  onExpired: () => void;
}

export function CheckoutCountdownTimer({ expiresAt, onExpired }: CheckoutCountdownTimerProps) {
  const { t } = useTranslation("billing");
  const [remaining, setRemaining] = useState(() => getRemaining(expiresAt));

  useEffect(() => {
    const interval = setInterval(() => {
      const r = getRemaining(expiresAt);
      setRemaining(r);
      if (r <= 0) {
        clearInterval(interval);
        onExpired();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, onExpired]);

  if (remaining <= 0) return null;

  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  const isLow = remaining < 120;

  return (
    // A timer is not a live region: screen readers can read it but are not interrupted every second.
    <div
      role="timer"
      className={cn(
        "flex items-center justify-center gap-2 text-sm",
        isLow ? "text-destructive" : "text-muted-foreground",
      )}
    >
      <Clock aria-hidden="true" className="size-4" />
      <span>
        {t("checkout.expiresIn")}{" "}
        <span className="font-mono font-semibold tabular-nums">
          {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
        </span>
      </span>
    </div>
  );
}

function getRemaining(expiresAt: string): number {
  const diff = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.floor(diff / 1000));
}
