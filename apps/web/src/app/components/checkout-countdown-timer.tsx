import { useState, useEffect } from "react";
import { Clock } from "lucide-react";

interface CheckoutCountdownTimerProps {
  expiresAt: string;
  onExpired: () => void;
}

export function CheckoutCountdownTimer({ expiresAt, onExpired }: CheckoutCountdownTimerProps) {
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
    <div className={`flex items-center gap-2 text-sm ${isLow ? "text-destructive" : "text-muted-foreground"}`}>
      <Clock className="size-4" />
      <span>
        Hết hạn trong{" "}
        <span className="font-mono font-medium">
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
