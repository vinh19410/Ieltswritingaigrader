import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { QuotaInfo } from "../api-client";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";

interface QuotaUsageBannerProps {
  quota: QuotaInfo;
}

export function QuotaUsageBanner({ quota }: QuotaUsageBannerProps) {
  const { remaining, total, resetAt } = quota;
  const hasActiveSub = useHasActiveSubscription();

  if (hasActiveSub) return null;

  if (remaining > 1) {
    return (
      <Alert className="border-blue-200 bg-blue-50 dark:bg-blue-950/30">
        <Info className="h-4 w-4 text-blue-600" />
        <AlertDescription className="text-blue-800 dark:text-blue-200">
          Còn {remaining}/{total} lượt chấm hôm nay
        </AlertDescription>
      </Alert>
    );
  }

  if (remaining === 1) {
    return (
      <Alert className="border-yellow-200 bg-yellow-50 dark:bg-yellow-950/30">
        <AlertTriangle className="h-4 w-4 text-yellow-600" />
        <AlertDescription className="text-yellow-800 dark:text-yellow-200">
          Còn 1 lượt cuối! Nâng cấp để chấm không giới hạn
        </AlertDescription>
      </Alert>
    );
  }

  const resetTime = formatResetTime(resetAt);

  return (
    <Alert className="border-red-200 bg-red-50 dark:bg-red-950/30">
      <AlertCircle className="h-4 w-4 text-red-600" />
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-red-800 dark:text-red-200">
          <p className="font-medium">Đã hết lượt chấm hôm nay</p>
          <p className="text-sm">Lượt chấm miễn phí sẽ reset lúc {resetTime}</p>
        </div>
        <Button asChild size="sm" className="w-fit">
          <Link to="/plans">Nâng cấp Student — 59,000đ/tháng</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function formatResetTime(resetAt: string): string {
  if (!resetAt) return "00:00";
  const date = new Date(resetAt);
  return date.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
