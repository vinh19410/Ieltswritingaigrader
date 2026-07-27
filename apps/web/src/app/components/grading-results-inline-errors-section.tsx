import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { LocateFixed, XCircle } from "lucide-react";
import type { EssayAnnotationItem, EssayAnnotationModel } from "./essay-annotation-view";
import type { CriterionKey } from "./grading-inline-error-criterion-styles";
import { CRITERION_ORDER, CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import {
  getSeverityBadgeClass,
  getSeverityBadgeLabel,
  shouldShowSeverityBadge,
} from "./grading-error-severity";
import { groupMatchedItemsByCriterion } from "./grading-results-inline-error-items";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { cn } from "./ui/utils";

export function InlineErrorsSection({
  items,
  onSelect,
  annotationModel,
}: {
  items: EssayAnnotationItem[];
  onSelect: (item: EssayAnnotationItem) => void;
  annotationModel?: EssayAnnotationModel | null;
}) {
  const { t } = useTranslation("common");
  const [selectedCriterion, setSelectedCriterion] = useState<CriterionKey | null>(null);

  // Build a synthetic model from the items array when no annotationModel is provided
  const syntheticModel = useMemo(
    () => ({
      segments: [],
      items,
      matchedCount: items.filter((i) => i.matched).length,
      unmatchedCount: items.filter((i) => !i.matched).length,
    }),
    [items]
  );

  const groups = useMemo(
    () => groupMatchedItemsByCriterion(annotationModel ?? syntheticModel),
    [annotationModel, syntheticModel]
  );

  const hasUncategorized = groups.uncategorized.length > 0;

  const allCriterionKeys: CriterionKey[] = hasUncategorized
    ? [...CRITERION_ORDER, "uncategorized"]
    : [...CRITERION_ORDER];

  // Auto-select the first criterion that has items; fall back to first key
  const activeKey =
    selectedCriterion ??
    (allCriterionKeys.find((k) => groups[k].length > 0) ?? allCriterionKeys[0]);

  const activeItems = activeKey ? (groups[activeKey] ?? []) : [];

  if (items.length === 0) return null;

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{t("grading.criterionNav.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Criterion tab controls — zero-count buttons render but are disabled */}
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label={t("grading.criterionNav.title")}>
          {allCriterionKeys.map((key) => {
            const style = CRITERION_STYLES[key];
            const count = groups[key].length;
            const isSelected = key === activeKey;
            const isDisabled = count === 0;

            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`criterion-panel-${key}`}
                disabled={isDisabled}
                onClick={() => setSelectedCriterion(key)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border p-2 text-left text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected ? style.buttonClass : "border-border bg-background hover:bg-muted/50",
                  isDisabled && "cursor-not-allowed opacity-40"
                )}
              >
                <span className="truncate">{t(style.labelKey)}</span>
                <Badge
                  variant="secondary"
                  className={cn("shrink-0 text-xs", isSelected && style.badgeClass)}
                >
                  {count}
                </Badge>
              </button>
            );
          })}
        </div>

        {/* Error list for the selected criterion */}
        {activeKey && (
          <div
            id={`criterion-panel-${activeKey}`}
            role="tabpanel"
            className="space-y-2"
          >
            {activeItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t("grading.criterionNav.empty")}</p>
            ) : (
              activeItems.map((item) => (
                <InlineErrorItem key={item.id} item={item} onSelect={onSelect} />
              ))
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function InlineErrorItem({
  item,
  onSelect,
}: {
  item: EssayAnnotationItem;
  onSelect: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("common");
  const style = item.criterion ? CRITERION_STYLES[item.criterion] : CRITERION_STYLES.uncategorized;

  const content = (
    <div className="flex gap-3">
      {item.matched ? (
        <LocateFixed className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {shouldShowSeverityBadge(item.severity) && (
            <Badge
              className={cn(
                "h-5 justify-center px-1.5 text-[10px] font-bold capitalize",
                getSeverityBadgeClass(item.severity)
              )}
              title={item.severity}
            >
              {getSeverityBadgeLabel(item.severity)}
            </Badge>
          )}
          <p className={cn("break-words text-sm font-medium line-through", style.textClass)}>
            {item.text}
          </p>
          {!item.matched && <Badge variant="outline">{t("grading.notFoundInEssay")}</Badge>}
        </div>
        <p className="break-words text-sm font-medium text-green-700 dark:text-green-400">
          {t("grading.correction")}: {item.correction}
        </p>
        {item.explanation && (
          <p className="break-words text-xs leading-relaxed text-muted-foreground">
            {item.explanation}
          </p>
        )}
        {item.instructorGuidance && (
          <p className="break-words text-xs leading-relaxed text-amber-700 dark:text-amber-400 italic">
            {item.instructorGuidance}
          </p>
        )}
        {item.ieltsSuggestion && (
          <p className="break-words text-xs leading-relaxed text-emerald-700 dark:text-emerald-400">
            {item.ieltsSuggestion}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{item.category}</p>
      </div>
    </div>
  );

  if (!item.matched) {
    return (
      <div className="rounded-lg border bg-muted/30 p-3 opacity-75" aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-controls={item.id}
      className="w-full rounded-lg border bg-background p-3 text-left transition hover:border-primary/60 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => onSelect(item)}
    >
      {content}
    </button>
  );
}
