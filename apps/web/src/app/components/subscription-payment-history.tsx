import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { getTransactionHistory } from "../api-client";
import { Receipt } from "lucide-react";

export function SubscriptionPaymentHistory() {
  const { data: transactions, isLoading } = useQuery({
    queryKey: ["transactions"],
    queryFn: getTransactionHistory,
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

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Receipt className="size-5" />
          Lịch sử thanh toán
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!transactions || transactions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có giao dịch nào</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="pb-2 font-medium text-muted-foreground">Ngày</th>
                  <th className="pb-2 font-medium text-muted-foreground">Số tiền</th>
                  <th className="pb-2 font-medium text-muted-foreground">Mã GD</th>
                  <th className="pb-2 font-medium text-muted-foreground">Ngân hàng</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((txn) => (
                  <tr key={txn.id} className="border-b last:border-0">
                    <td className="py-2">
                      {new Date(txn.transactionDate).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="py-2 font-medium">
                      {txn.amount.toLocaleString("vi-VN")}đ
                    </td>
                    <td className="py-2 font-mono text-xs">{txn.orderCode}</td>
                    <td className="py-2">{txn.bankGateway}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
