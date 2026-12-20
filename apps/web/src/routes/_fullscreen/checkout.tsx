import { useState, useEffect, useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createOrder, cancelOrder, getOrderStatus, getAuthHeaders, getOrderStreamUrl } from "../../app/api-client";
import { watchCheckoutOrder } from "../../app/checkout-order-stream";
import { CheckoutQrDisplay } from "../../app/components/checkout-qr-display";
import { CheckoutCountdownTimer } from "../../app/components/checkout-countdown-timer";
import { CheckoutSuccessView } from "../../app/components/checkout-success-view";
import { Button } from "../../app/components/ui/button";
import { Loader2 } from "lucide-react";
import type { OrderPeriod, CreateOrderResponse } from "@writebuddy/contracts";

interface CheckoutSearch {
  tier: string;
  period: string;
}

export const Route = createFileRoute("/_fullscreen/checkout")({
  validateSearch: (search: Record<string, unknown>): CheckoutSearch => ({
    tier: (search.tier as string) || "premium",
    period: (search.period as string) || "monthly",
  }),
  component: CheckoutPage,
});

type CheckoutState = "loading" | "qr_displayed" | "confirmed" | "expired" | "error";

function CheckoutPage() {
  const { tier, period } = Route.useSearch();
  const navigate = useNavigate();
  const [state, setState] = useState<CheckoutState>("loading");
  const [order, setOrder] = useState<CreateOrderResponse | null>(null);
  const [error, setError] = useState<string>("");
  const [orderKey, setOrderKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function initOrder() {
      try {
        const result = await createOrder({ tier: tier as 'premium', period: period as OrderPeriod });
        if (!cancelled) {
          setOrder(result);
          setState("qr_displayed");
        }
      } catch (err) {
        if (!cancelled) {
          setError("Không thể tạo đơn hàng. Vui lòng thử lại.");
          setState("error");
        }
      }
    }

    initOrder();
    return () => { cancelled = true; };
  }, [tier, period, orderKey]);

  useEffect(() => {
    if (!order) return;

    const controller = new AbortController();
    void watchCheckoutOrder({
      orderId: order.orderId,
      expiresAt: order.expiresAt,
      streamUrl: getOrderStreamUrl(order.orderId),
      getAuthHeaders,
      getOrderStatus,
      onConfirmed: () => setState("confirmed"),
      onExpired: () => setState((prev) => (prev === "confirmed" ? prev : "expired")),
      signal: controller.signal,
    });

    return () => {
      controller.abort();
    };
  }, [order]);

  const handleCancel = useCallback(async () => {
    if (!order) return;
    try {
      await cancelOrder(order.orderId);
    } catch { /* ignore */ }
    void navigate({ to: "/plans" });
  }, [order, navigate]);

  const handleExpired = useCallback(() => {
    setState((prev) => (prev === "confirmed" ? prev : "expired"));
  }, []);

  if (state === "confirmed") {
    return <CheckoutSuccessView />;
  }

  if (state === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
        <p className="text-destructive">{error}</p>
        <Button onClick={() => void navigate({ to: "/plans" })}>
          Quay lại
        </Button>
      </div>
    );
  }

  if (state === "loading" || !order) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="size-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-6 px-4 py-8">
      <h1 className="text-2xl font-bold">Thanh toán</h1>

      <CheckoutQrDisplay
        qrUrl={order.qrUrl}
        orderCode={order.orderCode}
        amount={order.amount}
        expired={state === "expired"}
      />

      {state !== "expired" && (
        <CheckoutCountdownTimer
          expiresAt={order.expiresAt}
          onExpired={handleExpired}
        />
      )}

      {state === "expired" && (
        <div className="text-center space-y-3">
          <p className="text-destructive font-medium">Đơn hàng đã hết hạn</p>
          <p className="text-xs text-muted-foreground">
            Nếu bạn vừa chuyển khoản sát giờ hết hạn, hệ thống vẫn tự động kiểm tra giao dịch trong vài phút tới.
          </p>
          <Button onClick={() => { setState("loading"); setOrder(null); setOrderKey((k) => k + 1); }}>
            Tạo đơn mới
          </Button>
        </div>
      )}

      {state === "qr_displayed" && (
        <Button variant="ghost" onClick={handleCancel} className="text-muted-foreground">
          Hủy đơn
        </Button>
      )}
    </div>
  );
}
