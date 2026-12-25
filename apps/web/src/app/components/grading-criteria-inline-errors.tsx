import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LocateFixed } from "lucide-react";
import type { InlineErrorCriterion } from "@writebuddy/contracts";
import type { EssayAnnotationItem } from "./essay-annotation-view";
import {
  getSeverityBadgeClass,
  shouldShowSeverityBadge,
  sortBySeverity,
} from "./grading-error-severity";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { cn } from "./ui/utils";

const COLLAPSED_COUNT = 3;

export function getErrorCardId(annotationId: string): string {
  return `${annotationId}-card`;
}

interface CriteriaInlineErrorsProps {
  criterion: InlineErrorCriterion;
  items: EssayAnnotationItem[];
  activeAnnotationId: string | null;
  /** The error whose card should be brought into view; the parent clears it in `onCardReady`. */
  requestedErrorId: string | null;
  /** Called once the requested card is in the page. */
  onCardReady: (annotationId: string) => void;
  onSelect: (item: EssayAnnotationItem) => void;
}

export function CriteriaInlineErrors({
  criterion,
  items,
  activeAnnotationId,
  requestedErrorId,
  onCardReady,
  onSelect,
}: CriteriaInlineErrorsProps) {
  const { t } = useTranslation(["common", "results"]);
  const [expanded, setExpanded] = useState(false);

  const matchedItems = useMemo(
    () => sortBySeverity(items.filter((i) => i.criterion === criterion)),
    [items, criterion]
  );

  const requestedPosition = matchedItems.findIndex((item) => item.id === requestedErrorId);
  // Done while rendering, so the requested card is in the page before the effect below runs.
  if (requestedPosition >= COLLAPSED_COUNT && !expanded) setExpanded(true);

  // Reported from here because the tab panel mounts its cards later than the click that chose the tab.
  useEffect(() => {
    if (requestedErrorId && requestedPosition >= 0) onCardReady(requestedErrorId);
  }, [requestedErrorId, requestedPosition, onCardReady]);

  if (matchedItems.length === 0) return null;

  const visibleItems = expanded ? matchedItems : matchedItems.slice(0, COLLAPSED_COUNT);
  const hiddenCount = matchedItems.length - COLLAPSED_COUNT;

  return (
    <div className="space-y-2.5">
      <h4 className="text-sm leading-5.5 font-semibold">
        {t("common:grading.criterionNav.title")} ({matchedItems.length})
      </h4>
      <ul className="space-y-2.5">
        {visibleItems.map((item) => (
          <li key={item.id}>
            <ErrorCard item={item} isActive={activeAnnotationId === item.id} onSelect={onSelect} />
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? t("results:errors.showLess")
            : t("results:errors.showMore", { count: hiddenCount })}
        </Button>
      )}
    </div>
  );
}

function ErrorCard({
  item,
  isActive,
  onSelect,
}: {
  item: EssayAnnotationItem;
  isActive: boolean;
  onSelect: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("results");

  return (
    <button
      type="button"
      id={getErrorCardId(item.id)}
      className={cn(
        "flex w-full flex-col gap-1.5 rounded-lg border bg-card px-3.5 py-3 text-left font-normal transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        isActive && "border-primary bg-brand-soft"
      )}
      onClick={() => onSelect(item)}
    >
      <span className="flex w-full items-center justify-between gap-2">
        {shouldShowSeverityBadge(item.severity) ? (
          <Badge className={getSeverityBadgeClass(item.severity)}>
            {t(`severity.${item.severity}`)}
          </Badge>
        ) : (
          <span />
        )}
        <span className="flex items-center gap-1 text-xs leading-4.5 text-muted-foreground">
          <LocateFixed className="size-3.5" aria-hidden="true" />
          {t("errors.viewInEssay")}
        </span>
      </span>
      <LabelledText label={t("errors.original")} className="text-danger-soft-foreground line-through">
        {item.text}
      </LabelledText>
      <LabelledText label={t("errors.fix")} className="font-semibold text-success-soft-foreground">
        {item.correction}
      </LabelledText>
      {item.explanation && (
        <span className="text-[0.8125rem] leading-5 break-words text-muted-foreground">
          {item.explanation}
        </span>
      )}
    </button>
  );
}

/** The label carries the meaning; colour and strike-through only repeat it. */
export function LabelledText({
  label,
  className,
  children,
}: {
  label: string;
  className: string;
  children: string;
}) {
  return (
    <span className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-2 text-sm leading-5.5">
      <span className="text-xs leading-5.5 font-semibold text-muted-foreground">{label}</span>
      <span lang="en" className={cn("break-words", className)}>
        {children}
      </span>
    </span>
  );
}
