import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardTitle } from "./ui/card";

type LogicAnalysisItem = NonNullable<GradingResult["logicAnalysis"]>[number];

/**
 * Single logic-chain row rendered as a 3-column grid (Current | Problem |
 * Recommended) with a numbered badge at the top-left corner. Column separation
 * uses divide borders (responsive-safe, no fragile absolute positioning). The
 * ArrowRight icon sits inline next to the Recommended label to signal the
 * "current → problem → recommended" flow direction.
 */
function LogicAnalysisCard({
  item,
  index,
}: {
  item: LogicAnalysisItem;
  index: number;
}) {
  const { t } = useTranslation("common");

  return (
    <Card className="relative overflow-visible">
      {/* Numbered badge anchored at the top-left corner of the card. */}
      <div className="absolute -top-3 -left-3 flex h-8 w-8 items-center justify-center rounded-full border-4 border-background bg-primary text-sm font-semibold text-primary-foreground">
        {index + 1}
      </div>
      <CardContent className="p-0">
        <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
          {/* Current reasoning chain. */}
          <div className="space-y-1 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("grading.logicAnalysis.currentLabel")}
            </p>
            <p className="text-xs text-muted-foreground/80">
              {t("grading.logicAnalysis.currentLogicHint")}
            </p>
            {item.essayQuote ? (
              <blockquote className="space-y-0.5 border-l-2 border-border pl-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("grading.logicAnalysis.essayQuoteLabel")}
                </p>
                <p className="text-sm italic leading-relaxed text-muted-foreground">
                  “{item.essayQuote}”
                </p>
              </blockquote>
            ) : null}
            <p className="text-sm font-medium leading-relaxed text-foreground">
              {item.currentLogic}
            </p>
          </div>

          {/* Problem column — destructive tint, optional flaw type tag. */}
          <div className="space-y-1 border-destructive/10 bg-destructive/5 p-4 md:border-l md:border-t-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
              {t("grading.logicAnalysis.problemLabel")}
            </p>
            <p className="text-xs text-destructive/70">
              {t("grading.logicAnalysis.problemHint")}
            </p>
            {item.flawType ? (
              <Badge variant="destructive" className="mb-1">
                {item.flawType}
              </Badge>
            ) : null}
            <p className="text-sm leading-relaxed text-foreground">
              {item.problem}
            </p>
          </div>

          {/* Recommended reasoning chain — primary tint. */}
          <div className="space-y-1 border-primary/10 bg-primary/5 p-4 md:border-l md:border-t-0">
            <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-primary">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              {t("grading.logicAnalysis.recommendedLabel")}
            </p>
            <p className="text-xs text-primary/70">
              {t("grading.logicAnalysis.recommendedHint")}
            </p>
            <p className="text-sm font-medium leading-relaxed text-foreground">
              {item.recommendedLogic}
            </p>
          </div>
        </div>
        {/* Before/after comparison strip — full width below the 3 columns.
            Historical entries without the new fields render no strip at all. */}
        {item.whatChanged || item.whyClearer ? (
          <div className="space-y-2 border-t border-border p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("grading.logicAnalysis.comparisonLabel")}
            </p>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {item.whatChanged ? (
                <p className="text-sm leading-relaxed text-foreground">
                  <span className="font-medium">
                    {t("grading.logicAnalysis.whatChangedLabel")}:{" "}
                  </span>
                  {item.whatChanged}
                </p>
              ) : null}
              {item.whyClearer ? (
                <p className="text-sm leading-relaxed text-foreground">
                  <span className="font-medium">
                    {t("grading.logicAnalysis.whyClearerLabel")}:{" "}
                  </span>
                  {item.whyClearer}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * Task 2 logic-chain table (examiner "Logic hiện tại → Vấn đề → Logic nên viết").
 * Placed next to Task Response because these are reasoning gaps, not sentence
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
    <section className="space-y-3 pt-2">
      <CardTitle className="text-lg">{t("grading.logicAnalysis.title")}</CardTitle>
      {hasData ? (
        <div className="space-y-3">
          {logicAnalysis!.map((item, index) => (
            <LogicAnalysisCard key={`logic-${index}`} item={item} index={index} />
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t("grading.logicAnalysis.historicalPlaceholder.body")}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
