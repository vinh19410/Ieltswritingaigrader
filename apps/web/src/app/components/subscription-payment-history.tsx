import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getTransactionHistory } from "../api-client";
import { ErrorState } from "./error-state";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Skeleton } from "./ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

const formatAmount = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;

export function SubscriptionPaymentHistory() {
  const { t, i18n } = useTranslation("billing");
  const { data: transactions, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["transactions"],
    queryFn: getTransactionHistory,
  });
  const formatDate = (date: string) =>
    new Date(date).toLocaleDateString(i18n.language.startsWith("en") ? "en-US" : "vi-VN");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Receipt aria-hidden="true" className="size-5 text-muted-foreground" />
          {t("history.title")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-24" />
        ) : isError && !transactions ? (
          <ErrorState
            title={t("history.loadFailed")}
            headingLevel={3}
            className="py-4"
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        ) : !transactions?.length ? (
          <p className="text-sm text-muted-foreground">{t("history.empty")}</p>
        ) : (
          <>
            <ul className="divide-y sm:hidden">
              {transactions.map((transaction) => (
                <li key={transaction.id} className="space-y-1 py-3 text-sm first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold tabular-nums">{formatAmount(transaction.amount)}</span>
                    <span className="text-muted-foreground">{formatDate(transaction.transactionDate)}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 text-muted-foreground">
                    <span className="min-w-0 font-mono text-xs break-all">{transaction.orderCode}</span>
                    <span>{transaction.bankGateway}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("history.date")}</TableHead>
                    <TableHead>{t("history.amount")}</TableHead>
                    <TableHead>{t("history.code")}</TableHead>
                    <TableHead>{t("history.bank")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell>{formatDate(transaction.transactionDate)}</TableCell>
                      <TableCell className="font-semibold tabular-nums">{formatAmount(transaction.amount)}</TableCell>
                      <TableCell className="font-mono text-xs">{transaction.orderCode}</TableCell>
                      <TableCell>{transaction.bankGateway}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
