import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { LocateFixed, XCircle } from "lucide-react";
import type { InlineErrorCriterion } from "@writebuddy/contracts";
import type { EssayAnnotationItem } from "./essay-annotation-view";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import {
  getSeverityBadgeClass,
  getSeverityBadgeLabel,
  shouldShowSeverityBadge,
  sortBySeverity,
} from "./grading-error-severity";
import { Badge } from "./ui/badge";
import { cn } from "./ui/utils";

interface CriteriaInlineErrorsProps {
  criterion: InlineErrorCriterion;
  items: EssayAnnotationItem[];
  onSelect: (item: EssayAnnotationItem) => void;
}

export function CriteriaInlineErrors({ criterion, items, onSelect }: CriteriaInlineErrorsProps) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState(false);

  const matchedItems = useMemo(
    () => sortBySeverity(items.filter((i) => i.criterion === criterion)),
    [items, criterion]
  );

  if (matchedItems.length === 0) return null;

  const visibleItems = expanded ? matchedItems : matchedItems.slice(0, 3);

  return (
    <div className="mt-4 space-y-2 border-t pt-4">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        {t("grading.criterionNav.title")} ({matchedItems.length})
      </p>
      <div className="space-y-2">
        {visibleItems.map((item) => (
          <CriteriaInlineErrorItem key={item.id} item={item} onSelect={onSelect} />
        ))}
      </div>
      {matchedItems.length > 3 && (
        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded
            ? t("grading.criterionNav.showLess", { defaultValue: "Ẩn bớt" })
            : t("grading.criterionNav.showMore", { count: matchedItems.length - 3, defaultValue: `Xem thêm ${matchedItems.length - 3} lỗi` })}
        </button>
      )}
    </div>
  );
}

function CriteriaInlineErrorItem({
  item,
  onSelect,
}: {
  item: EssayAnnotationItem;
  onSelect: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("common");
  const style = item.criterion ? CRITERION_STYLES[item.criterion] : CRITERION_STYLES.uncategorized;

  const content = (
    <div className="flex gap-2">
      {item.matched ? (
        <LocateFixed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
      ) : (
        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {shouldShowSeverityBadge(item.severity) && (
            <Badge
              className={cn(
                "h-4 justify-center px-1.5 text-[10px] font-bold capitalize",
                getSeverityBadgeClass(item.severity)
              )}
              title={item.severity}
            >
              {getSeverityBadgeLabel(item.severity)}
            </Badge>
          )}
          <p className={cn("break-words text-xs font-medium line-through", style.textClass)}>
            {item.text}
          </p>
          {!item.matched && (
            <Badge variant="outline" className="text-xs">
              {t("grading.notFoundInEssay")}
            </Badge>
          )}
        </div>
        <p className="break-words text-xs font-medium text-green-700 dark:text-green-400">
          → {item.correction}
        </p>
        {item.explanation && (
          <p className="break-words text-xs leading-relaxed text-muted-foreground">
            {item.explanation}
          </p>
        )}
      </div>
    </div>
  );

  if (!item.matched) {
    return (
      <div className="rounded-md border bg-muted/30 px-2.5 py-2 opacity-75" aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-controls={item.id}
      className="w-full rounded-md border bg-background px-2.5 py-2 text-left transition hover:border-primary/60 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => onSelect(item)}
    >
      {content}
    </button>
  );
}
