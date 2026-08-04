import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type LogicAnalysisItem = NonNullable<GradingResult["logicAnalysis"]>[number];

/**
 * Task 2 logic-chain table (examiner "Logic hiện tại → Vấn đề → Logic nên viết").
 * Placed next to Task Response because these are reasoning gaps, not sentence errors.
 * Renders nothing when the field is absent (Task 1 / older stored results).
 */
function LogicAnalysisCard({ item }: { item: LogicAnalysisItem }) {
  const { t } = useTranslation("common");

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("grading.logicAnalysis.currentLabel")}
          </p>
          <p className="text-sm font-medium leading-relaxed text-foreground">{item.currentLogic}</p>
        </div>
        <div className="rounded-md border-l-4 border-destructive/50 bg-destructive/5 px-3 py-2">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-destructive">
            {t("grading.logicAnalysis.problemLabel")}
          </p>
          <p className="text-sm leading-relaxed text-foreground">{item.problem}</p>
        </div>
        <div className="rounded-md border-l-4 border-primary/50 bg-primary/5 px-3 py-2">
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-primary">
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            {t("grading.logicAnalysis.recommendedLabel")}
          </p>
          <p className="text-sm font-medium leading-relaxed text-foreground">{item.recommendedLogic}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function GradingLogicAnalysisSection({
  logicAnalysis,
}: {
  logicAnalysis?: GradingResult["logicAnalysis"];
}) {
  const { t } = useTranslation("common");

  if (!logicAnalysis || logicAnalysis.length === 0) return null;

  return (
    <section className="space-y-3 lg:col-span-2">
      <CardTitle className="text-lg">{t("grading.logicAnalysis.title")}</CardTitle>
      <div className="grid gap-3 md:grid-cols-2">
        {logicAnalysis.map((item, index) => (
          <LogicAnalysisCard key={`logic-${index}`} item={item} />
        ))}
      </div>
    </section>
  );
}
