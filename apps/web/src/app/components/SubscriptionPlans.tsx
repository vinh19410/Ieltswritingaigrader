import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Check, Sparkles } from "lucide-react";
import { PRICING_TIERS } from "@writebuddy/contracts";

export function SubscriptionPlans() {
  const [annual, setAnnual] = useState(false);
  const navigate = useNavigate();

  const freeTier = PRICING_TIERS.free;
  const premiumTier = PRICING_TIERS.premium;

  const premiumPrice = annual
    ? `499,000đ`
    : `59,000đ`;
  const premiumPeriod = annual ? "năm" : "tháng";

  return (
    <div className="w-full max-w-4xl mx-auto space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-3xl font-bold">Chọn gói phù hợp với bạn</h2>
        <p className="text-muted-foreground">
          Bắt đầu miễn phí, nâng cấp khi bạn cần
        </p>
      </div>

      <div className="flex justify-center">
        <div className="relative inline-flex items-center gap-3">
          <span className={`text-sm font-medium ${!annual ? "text-foreground" : "text-muted-foreground"}`}>
            Hàng tháng
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={annual}
            onClick={() => setAnnual(!annual)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${annual ? "bg-primary" : "bg-muted"}`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${annual ? "translate-x-6" : "translate-x-1"}`}
            />
          </button>
          <span className={`text-sm font-medium ${annual ? "text-foreground" : "text-muted-foreground"}`}>
            Hàng năm
          </span>
          <Badge variant="secondary" className="absolute left-full ml-2 text-xs">
            Tiết kiệm 30%
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle>{freeTier.name}</CardTitle>
            <div className="pt-4">
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-bold">0đ</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2">
              {freeTier.features.map((feature, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                  <span className="text-sm">{feature}</span>
                </li>
              ))}
            </ul>
            <Button className="w-full" variant="outline" disabled>
              Bắt đầu ngay
            </Button>
          </CardContent>
        </Card>

        <Card className="relative border-2 border-primary shadow-lg">
          <div className="absolute -top-3 left-1/2 -translate-x-1/2">
            <Badge className="bg-primary">
              <Sparkles className="w-3 h-3 mr-1" />
              Phổ biến nhất
            </Badge>
          </div>
          <CardHeader>
            <CardTitle>{premiumTier.name}</CardTitle>
            <div className="pt-4">
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-bold">{premiumPrice}</span>
                <span className="text-muted-foreground">/ {premiumPeriod}</span>
              </div>
              <p className={`text-sm text-muted-foreground mt-1 transition-opacity ${annual ? "opacity-100" : "opacity-0"}`}>
                ~42,000đ/tháng
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2">
              {premiumTier.features.map((feature, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                  <span className="text-sm">{feature}</span>
                </li>
              ))}
            </ul>
            <Button
              className="w-full"
              onClick={() => void navigate({
                to: "/checkout",
                search: { tier: "premium", period: annual ? "yearly" : "monthly" },
              })}
            >
              Nâng cấp
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="text-center space-y-3">
        <p className="text-sm text-muted-foreground">
          Thanh toán qua chuyển khoản ngân hàng (VietQR)
        </p>
        <p className="text-sm text-muted-foreground">
          Giải pháp cho trung tâm?{" "}
          <a href="mailto:contact@writebuddy.io" className="underline hover:text-foreground">
            Liên hệ chúng tôi
          </a>
        </p>
      </div>
    </div>
  );
}
