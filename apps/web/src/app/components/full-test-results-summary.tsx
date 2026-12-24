import { useTranslation } from "react-i18next";
import type { FullTestDisplayResult } from "../app-flow-store";
import { getFullTestTaskBand, isNoResponseResult } from "./full-test-result-display";
import { cn } from "./ui/utils";

export function FullTestResultsSummary({
  task1Result,
  task2Result,
  averageBand,
}: {
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  averageBand: number | null;
}) {
  const { t } = useTranslation(["common", "exam"]);

  return (
    <section aria-label={t("exam:results.summaryLabel")} className="grid gap-3 sm:grid-cols-3">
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
    </section>
  );
}

function SummaryItem({
  label,
  value,
  noResponse = false,
  emphasized = false,
}: {
  label: string;
  value: number | null;
  noResponse?: boolean;
  emphasized?: boolean;
}) {
  const { t } = useTranslation(["common", "exam"]);
  const hasScore = value !== null && !noResponse;

  return (
    <div
      className={cn(
        "rounded-xl border p-5 shadow-xs",
        emphasized
          ? "border-brand-soft-border bg-brand-soft text-brand-soft-foreground"
          : "bg-card text-card-foreground",
      )}
    >
      <p className={cn("text-sm font-medium", !emphasized && "text-muted-foreground")}>{label}</p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
        {hasScore ? (
          <>
            <span className="text-3xl leading-9 font-extrabold tabular-nums">{value.toFixed(1)}</span>
            <span className={cn("text-xs", !emphasized && "text-muted-foreground")}>
              {t("exam:results.outOf")}
            </span>
          </>
        ) : (
          <span className="text-base leading-9 font-semibold">
            {noResponse ? t("fullTest.results.noResponse") : t("exam:results.notGraded")}
          </span>
        )}
      </p>
    </div>
  );
}
