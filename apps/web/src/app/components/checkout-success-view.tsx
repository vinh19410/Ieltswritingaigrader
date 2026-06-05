import { useNavigate } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { CheckCircle } from "lucide-react";

export function CheckoutSuccessView() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
        <CheckCircle className="size-10 text-green-600" />
      </div>
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">Thanh toán thành công!</h2>
        <p className="text-muted-foreground">
          Bạn đã là thành viên Premium. Tận hưởng đầy đủ tính năng của WriteBuddy.
        </p>
      </div>
      <Button onClick={() => void navigate({ to: "/" })} size="lg">
        Về trang chủ
      </Button>
    </div>
  );
}
