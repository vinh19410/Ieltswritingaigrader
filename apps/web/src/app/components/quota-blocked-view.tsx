import { Lock } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";

interface QuotaBlockedViewProps {
  resetAt: string;
}

export function QuotaBlockedView({ resetAt }: QuotaBlockedViewProps) {
  const resetTime = formatResetTime(resetAt);
  const resetDate = formatResetDate(resetAt);
  const hasActiveSub = useHasActiveSubscription();

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-muted">
          <Lock className="size-8 text-muted-foreground" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-semibold">Đã hết lượt chấm hôm nay</h2>
          <p className="text-muted-foreground">
            Bạn đã sử dụng hết 3 lượt chấm miễn phí. Lượt mới vào lúc{" "}
            <span className="font-medium">{resetTime}</span> ngày{" "}
            <span className="font-medium">{resetDate}</span>.
          </p>
        </div>

        <div className="flex flex-col items-center gap-3">
          {!hasActiveSub && (
            <Button asChild size="lg">
              <Link to="/plans">Nâng cấp để chấm không giới hạn</Link>
            </Button>
          )}
          <Link
            to="/questions"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Quay lại danh sách đề
          </Link>
        </div>
      </div>
    </div>
  );
}

function formatResetTime(resetAt: string): string {
  if (!resetAt) return "00:00";
  const date = new Date(resetAt);
  if (isNaN(date.getTime())) return "00:00";
  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

function formatResetDate(resetAt: string): string {
  if (!resetAt) return "";
  const date = new Date(resetAt);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
