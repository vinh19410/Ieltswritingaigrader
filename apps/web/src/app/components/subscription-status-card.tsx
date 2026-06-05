import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { getSubscription, toggleAutoRenew, cancelSubscription } from "../api-client";
import { CreditCard, Calendar, ArrowUpRight } from "lucide-react";

export function SubscriptionStatusCard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const { data: subscription, isLoading } = useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscription,
  });

  const toggleMutation = useMutation({
    mutationFn: (autoRenew: boolean) => toggleAutoRenew(autoRenew),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["subscription"] }),
  });

  const cancelMutation = useMutation({
    mutationFn: cancelSubscription,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["subscription"] });
      setShowCancelConfirm(false);
    },
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="h-24 animate-pulse rounded bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (!subscription) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-5" />
            Gói đăng ký
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Miễn phí</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Nâng cấp lên Student để sử dụng đầy đủ tính năng.
          </p>
          <Button
            size="sm"
            onClick={() => void navigate({ to: "/plans" })}
          >
            <ArrowUpRight className="size-4 mr-1" />
            Nâng cấp
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (subscription.status === "expired") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="size-5" />
            Gói đăng ký
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="destructive">Hết hạn</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Gói Student đã hết hạn. Gia hạn để tiếp tục sử dụng đầy đủ tính năng.
          </p>
          <Button
            size="sm"
            onClick={() => void navigate({ to: "/plans" })}
          >
            <ArrowUpRight className="size-4 mr-1" />
            Gia hạn
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statusMap = {
    active: { label: "Đang hoạt động", variant: "default" as const },
    cancelled: { label: "Đã hủy", variant: "secondary" as const },
    expired: { label: "Hết hạn", variant: "destructive" as const },
  };

  const status = statusMap[subscription.status] || statusMap.expired;
  const endDate = new Date(subscription.endDate).toLocaleDateString("vi-VN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const periodLabel = subscription.period === "yearly" ? "Hàng năm" : "Hàng tháng";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="size-5" />
          Gói đăng ký
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Badge>Student</Badge>
          <Badge variant={status.variant}>{status.label}</Badge>
          <span className="text-sm text-muted-foreground">• {periodLabel}</span>
        </div>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="size-4" />
          <span>Hết hạn: {endDate}</span>
        </div>

        {subscription.status === "active" && (
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Tự động gia hạn</p>
              <p className="text-xs text-muted-foreground">
                {subscription.autoRenew ? "Bạn sẽ nhận nhắc nhở gia hạn trước khi hết hạn" : "Gói sẽ hết hạn và chuyển về miễn phí"}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={subscription.autoRenew}
              onClick={() => toggleMutation.mutate(!subscription.autoRenew)}
              disabled={toggleMutation.isPending}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${subscription.autoRenew ? "bg-primary" : "bg-muted"}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${subscription.autoRenew ? "translate-x-6" : "translate-x-1"}`}
              />
            </button>
          </div>
        )}

        {subscription.status === "active" && !showCancelConfirm && (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setShowCancelConfirm(true)}
          >
            Hủy gói
          </Button>
        )}

        {showCancelConfirm && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 space-y-3">
            <p className="text-sm font-medium">Bạn có chắc muốn hủy gói Student?</p>
            <p className="text-xs text-muted-foreground">
              Bạn vẫn có thể sử dụng đến ngày {endDate}. Sau đó sẽ chuyển về gói miễn phí.
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? "Đang hủy..." : "Xác nhận hủy"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowCancelConfirm(false)}
              >
                Giữ gói
              </Button>
            </div>
          </div>
        )}

        {subscription.status === "cancelled" && (
          <Button
            size="sm"
            onClick={() => void navigate({
              to: "/checkout",
              search: { tier: "student", period: subscription.period },
            })}
          >
            Gia hạn
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
