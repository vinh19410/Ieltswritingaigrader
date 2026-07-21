import { useTranslation } from "react-i18next";
import type { FullTestDisplayResult } from "../app-flow-store";
import { getFullTestTaskBand, isNoResponseResult } from "./full-test-result-display";
import { Card, CardContent } from "./ui/card";

export function FullTestResultsSummary({
  task1Result,
  task2Result,
  averageBand,
}: {
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  averageBand: number | null;
}) {
  const { t } = useTranslation("common");

  return (
    <Card>
      <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
        <SummaryItem
          label={t("fullTest.setup.task1Label")}
          value={getFullTestTaskBand(task1Result)}
          noResponse={isNoResponseResult(task1Result)}
        />
        <SummaryItem
          label={t("fullTest.setup.task2Label")}
          value={getFullTestTaskBand(task2Result)}
          noResponse={isNoResponseResult(task2Result)}
        />
        <SummaryItem label={t("fullTest.results.average")} value={averageBand} emphasized />
      </CardContent>
    </Card>
  );
}

function SummaryItem({
  label,
  value,
  noResponse = false,
  emphasized,
}: {
  label: string;
  value: number | null;
  noResponse?: boolean;
  emphasized?: boolean;
}) {
  const { t } = useTranslation("common");

  return (
    <div className="rounded-lg border bg-muted/30 p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-center gap-2">
        <span className={`text-2xl font-bold tabular-nums ${emphasized ? "text-primary" : ""}`}>
          {value == null
            ? "-"
            : noResponse
              ? t("fullTest.results.noResponse")
              : value.toFixed(1)}
        </span>
      </div>
    </div>
  );
}
