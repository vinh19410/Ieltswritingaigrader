import type { ReactNode } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GradingResult } from "../app-flow-store";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";

type LogicAnalysisItem = NonNullable<GradingResult["logicAnalysis"]>[number];

/**
 * One link of the argument: what the essay says, what is missing, how to reason instead.
 * The three parts sit side by side when there is room and stack on narrow surfaces.
 */
function LogicAnalysisCard({
  item,
  index,
}: {
  item: LogicAnalysisItem;
  index: number;
}) {
  const { t } = useTranslation(["common", "results"]);
  const itemLabel = t("results:logic.itemLabel", {
    index: index + 1,
    defaultValue: "Lập luận {{index}}",
  });

  return (
    <Card className="gap-0 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <h3 className="text-sm leading-5.5 font-semibold">{itemLabel}</h3>
        {item.flawType ? (
          <Badge variant="danger" lang="en">
            {item.flawType}
          </Badge>
        ) : null}
      </div>
      <div className="grid divide-y @3xl:grid-cols-3 @3xl:divide-x @3xl:divide-y-0">
        <div className="min-w-0 space-y-2 p-4">
          <LogicLabel
            label={t("grading.logicAnalysis.currentLabel")}
            hint={t("grading.logicAnalysis.currentLogicHint")}
            className="text-muted-foreground"
          />
          <p className="text-sm leading-5.5 break-words">{item.currentLogic}</p>
          {item.essayQuote ? (
            <div className="border-l-2 border-border-strong pl-3">
              <p className="text-xs leading-4.5 font-semibold text-muted-foreground">
                {t("grading.logicAnalysis.essayQuoteLabel")}
              </p>
              <blockquote
                lang="en"
                className="font-serif text-sm leading-5.5 break-words text-muted-foreground"
              >
                “{item.essayQuote}”
              </blockquote>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-2 bg-danger-soft p-4">
          <LogicLabel
            icon={<TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />}
            label={t("grading.logicAnalysis.problemLabel")}
            hint={t("grading.logicAnalysis.problemHint")}
            className="text-danger-soft-foreground"
          />
          <p className="text-sm leading-5.5 break-words">{item.problem}</p>
        </div>

        <div className="min-w-0 space-y-2 bg-success-soft p-4">
          <LogicLabel
            icon={<Check className="size-3.5 shrink-0" aria-hidden="true" />}
            label={t("grading.logicAnalysis.recommendedLabel")}
            hint={t("grading.logicAnalysis.recommendedHint")}
            className="text-success-soft-foreground"
          />
          <p className="text-sm leading-5.5 font-medium break-words">{item.recommendedLogic}</p>
        </div>
      </div>
      {/* Results graded before these fields existed have no comparison to show. */}
      {item.whatChanged || item.whyClearer ? (
        <div className="space-y-1.5 border-t px-4 py-3">
          <p className="text-xs leading-4.5 font-semibold text-muted-foreground">
            {t("grading.logicAnalysis.comparisonLabel")}
          </p>
          <div className="grid gap-x-6 gap-y-1.5 text-[0.8125rem] leading-5 @3xl:grid-cols-2">
            {item.whatChanged ? (
              <p className="min-w-0 break-words">
                <span className="font-semibold">{t("grading.logicAnalysis.whatChangedLabel")}: </span>
                {item.whatChanged}
              </p>
            ) : null}
            {item.whyClearer ? (
              <p className="min-w-0 break-words">
                <span className="font-semibold">{t("grading.logicAnalysis.whyClearerLabel")}: </span>
                {item.whyClearer}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

function LogicLabel({
  icon,
  label,
  hint,
  className,
}: {
  icon?: ReactNode;
  label: string;
  hint: string;
  className: string;
}) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-1.5 text-xs leading-4.5", className)}>
      {icon}
      <span className="font-semibold">{label}</span>
      <span lang="en">{hint}</span>
    </p>
  );
}

/**
 * Task 2 logic-chain table (examiner "Logic hiện tại → Vấn đề → Logic nên viết").
 * It has its own full-width section because these are reasoning gaps, not sentence
 * errors. For Task 2 submissions that have no logicAnalysis data (historical
 * grades from before the feature landed), render a placeholder card explaining
 * the absence — fail-closed on unknown / non-task2 surfaces so Task 1 and
 * missing-context callers keep the previous silent behavior.
 */
export function GradingLogicAnalysisSection({
  logicAnalysis,
  task,
}: {
  logicAnalysis?: GradingResult["logicAnalysis"];
  task?: "task1" | "task2";
}) {
  const { t } = useTranslation("common");
  const hasData = Array.isArray(logicAnalysis) && logicAnalysis.length > 0;

  if (!hasData && task !== "task2") return null;

  return (
    <section className="space-y-3">
      <h2 className="text-base leading-6 font-semibold">{t("grading.logicAnalysis.title")}</h2>
      {hasData ? (
        <ol className="space-y-3">
          {logicAnalysis.map((item, index) => (
            <li key={`logic-${index}`}>
              <LogicAnalysisCard item={item} index={index} />
            </li>
          ))}
        </ol>
      ) : (
        <Card className="px-5 py-4 text-sm leading-5.5 text-muted-foreground">
          {t("grading.logicAnalysis.historicalPlaceholder.body")}
        </Card>
      )}
    </section>
  );
}
