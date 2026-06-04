import { Card, CardContent } from "./ui/card";
import { QrCode } from "lucide-react";

interface CheckoutQrDisplayProps {
  qrUrl: string;
  orderCode: string;
  amount: number;
  expired: boolean;
}

export function CheckoutQrDisplay({ qrUrl, orderCode, amount, expired }: CheckoutQrDisplayProps) {
  const amountFormatted = amount.toLocaleString("vi-VN");

  return (
    <Card className={`w-full ${expired ? "opacity-50" : ""}`}>
      <CardContent className="flex flex-col items-center gap-4 p-6">
        <div className="relative">
          <img
            src={qrUrl}
            alt="QR Code thanh toán"
            className="h-56 w-56 rounded-lg border"
            loading="eager"
          />
          {expired && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/80">
              <QrCode className="size-12 text-muted-foreground" />
            </div>
          )}
        </div>

        <div className="w-full space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Số tiền</span>
            <span className="font-bold text-lg">{amountFormatted}đ</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Nội dung CK</span>
            <span className="font-mono font-bold">{orderCode}</span>
          </div>
        </div>

        <div className="w-full rounded-lg bg-muted p-3 text-xs text-muted-foreground space-y-1">
          <p className="font-medium text-foreground">Hướng dẫn:</p>
          <p>1. Mở app ngân hàng, quét mã QR ở trên</p>
          <p>2. Hoặc chuyển khoản thủ công với nội dung: <strong>{orderCode}</strong></p>
          <p>3. Hệ thống sẽ tự động xác nhận trong vài giây</p>
        </div>
      </CardContent>
    </Card>
  );
}
