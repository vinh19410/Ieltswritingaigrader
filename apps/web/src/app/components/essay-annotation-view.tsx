import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  findEssayQuoteMatches,
  inlineErrorCriterionSchema,
  type ErrorSeverity,
  type GrammarError,
  type InlineErrorCriterion,
} from "@writebuddy/contracts";
import { cn } from "./ui/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import {
  getSeverityBadgeClass,
  parseErrorSeverity,
  shouldShowSeverityBadge,
} from "./grading-error-severity";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

export type EssayAnnotationItem = {
  id: string;
  category: string;
  categoryIndex: number;
  exampleIndex: number;
  text: string;
  correction: string;
  explanation: string;
  matched: boolean;
  // present on new AI responses; absent on legacy saved results
  criterion?: InlineErrorCriterion;
  instructorGuidance?: string;
  ieltsSuggestion?: string;
  severity?: ErrorSeverity;
  errorType?: string;
};

type TextSegment = { kind: "text"; content: string };
type AnnotatedSegment = {
  kind: "annotation";
  id: string;
  content: string;
  correction: string;
  explanation: string;
  criterion?: InlineErrorCriterion;
  severity?: ErrorSeverity;
};
export type EssayAnnotationSegment = TextSegment | AnnotatedSegment;

export type EssayAnnotationModel = {
  segments: EssayAnnotationSegment[];
  items: EssayAnnotationItem[];
  matchedCount: number;
  unmatchedCount: number;
};

function toAnnotationId(idPrefix: string, categoryIndex: number, exampleIndex: number): string {
  const safePrefix = idPrefix.replace(/[^A-Za-z0-9_-]/g, "") || "essay";
  return `${safePrefix}-annotation-${categoryIndex}-${exampleIndex}`;
}

export function createEssayAnnotationModel(
  content: string,
  errors: GrammarError[],
  idPrefix = "essay"
): EssayAnnotationModel {
  const items: EssayAnnotationItem[] = [];
  const candidates: Array<{ item: EssayAnnotationItem; content: string; start: number; end: number; order: number }> = [];
  let itemOrder = 0;

  errors.forEach((errorCategory, categoryIndex) => {
    errorCategory.examples.forEach((example, exampleIndex) => {
      const item: EssayAnnotationItem = {
        id: toAnnotationId(idPrefix, categoryIndex, exampleIndex),
        category: errorCategory.category,
        categoryIndex,
        exampleIndex,
        text: example.text,
        correction: example.correction,
        explanation: example.explanation,
        matched: false,
        criterion: parseInlineErrorCriterion((example as { criterion?: unknown }).criterion),
        instructorGuidance: (example as { instructorGuidance?: string }).instructorGuidance,
        ieltsSuggestion: (example as { ieltsSuggestion?: string }).ieltsSuggestion,
        // soft-parse: legacy results without severity/errorType keep fields undefined
        severity: parseErrorSeverity((example as { severity?: unknown }).severity),
        errorType:
          typeof (example as { errorType?: unknown }).errorType === "string"
            ? (example as { errorType: string }).errorType
            : undefined,
      };

      items.push(item);

      findEssayQuoteMatches(content, example.text).forEach((match) => {
        candidates.push({ item, content: match.text, start: match.start, end: match.end, order: itemOrder });
      });

      itemOrder += 1;
    });
  });

  candidates.sort((a, b) => a.start - b.start || b.content.length - a.content.length || a.order - b.order);

  const positioned: Array<{ item: EssayAnnotationItem; content: string; start: number; end: number }> = [];
  const assignedIds = new Set<string>();
  const occupiedRanges: Array<{ start: number; end: number }> = [];

  for (const candidate of candidates) {
    if (assignedIds.has(candidate.item.id)) continue;

    const start = candidate.start;
    const end = candidate.end;
    const overlaps = occupiedRanges.some((range) => start < range.end && end > range.start);
    if (overlaps) continue;

    candidate.item.matched = true;
    candidate.item.text = candidate.content;
    assignedIds.add(candidate.item.id);
    occupiedRanges.push({ start, end });
    positioned.push({ item: candidate.item, content: candidate.content, start, end });
  }

  positioned.sort((a, b) => a.start - b.start);

  const segments: EssayAnnotationSegment[] = [];
  let cursor = 0;

  for (const entry of positioned) {
    if (entry.start > cursor) {
      segments.push({ kind: "text", content: content.slice(cursor, entry.start) });
    }

    segments.push({
      kind: "annotation",
      id: entry.item.id,
      content: entry.content,
      correction: entry.item.correction,
      explanation: entry.item.explanation,
      criterion: entry.item.criterion,
      severity: entry.item.severity,
    });
    cursor = entry.end;
  }

  if (cursor < content.length) {
    segments.push({ kind: "text", content: content.slice(cursor) });
  }

  const matchedCount = items.filter((item) => item.matched).length;
  return {
    segments,
    items,
    matchedCount,
    unmatchedCount: items.length - matchedCount,
  };
}

function parseInlineErrorCriterion(value: unknown): InlineErrorCriterion | undefined {
  const parsed = inlineErrorCriterionSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function getUnmatchedErrors(content: string, errors: GrammarError[]): GrammarError[] {
  const model = createEssayAnnotationModel(content, errors);
  return errors.flatMap((errorCategory, categoryIndex) => {
    const examples = errorCategory.examples.filter((_, exampleIndex) => {
      const item = model.items.find(
        (candidate) => candidate.categoryIndex === categoryIndex && candidate.exampleIndex === exampleIndex
      );
      return item?.matched !== true;
    });

    return examples.length > 0 ? [{ ...errorCategory, count: examples.length, examples }] : [];
  });
}

export type EssayAnnotationSelection = { id: string; criterion?: InlineErrorCriterion };

interface EssayAnnotationViewProps {
  content: string;
  errors: GrammarError[];
  model?: EssayAnnotationModel;
  idPrefix?: string;
  activeAnnotationId?: string | null;
  /** Return true when the fix is shown elsewhere on screen, so the popover stays closed. */
  onAnnotationSelect?: (annotation: EssayAnnotationSelection) => boolean;
  /** Offered inside the popover for errors that also have a card in the criterion lists. */
  onShowInList?: (annotation: EssayAnnotationSelection) => void;
}

export function EssayAnnotationView({
  content,
  errors,
  model,
  idPrefix,
  activeAnnotationId,
  onAnnotationSelect,
  onShowInList,
}: EssayAnnotationViewProps) {
  const generatedModel = useMemo(
    () => createEssayAnnotationModel(content, errors, idPrefix),
    [content, errors, idPrefix]
  );
  const annotationModel = model ?? generatedModel;
  const lastIndex = annotationModel.segments.length - 1;

  return (
    <p
      lang="en"
      className="font-serif text-[0.96875rem] leading-[1.95] break-words whitespace-pre-wrap"
    >
      {annotationModel.segments.map((segment, index) =>
        segment.kind === "text" ? (
          <span key={`text-${index}`}>
            {trimEssayEdges(segment.content, index === 0, index === lastIndex)}
          </span>
        ) : (
          <AnnotatedSpan
            key={segment.id}
            segment={segment}
            isActive={activeAnnotationId === segment.id}
            onSelect={onAnnotationSelect}
            onShowInList={onShowInList}
          />
        )
      )}
    </p>
  );
}

/** Sections left empty in the writing room become blank lines around the essay; hide them. */
function trimEssayEdges(text: string, isFirst: boolean, isLast: boolean) {
  const withoutLeading = isFirst ? text.replace(/^\s*\n/, "") : text;
  return isLast ? withoutLeading.trimEnd() : withoutLeading;
}

function pressOnEnterOrSpace(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Enter" && event.key !== " ") return;
  // Space would otherwise scroll the page.
  event.preventDefault();
  event.currentTarget.click();
}

/** A span rather than a <button>, which could not wrap across lines like the text around it. */
function AnnotatedSpan({
  segment,
  isActive,
  onSelect,
  onShowInList,
}: {
  segment: AnnotatedSegment;
  isActive: boolean;
  onSelect?: EssayAnnotationViewProps["onAnnotationSelect"];
  onShowInList?: EssayAnnotationViewProps["onShowInList"];
}) {
  const { t } = useTranslation(["results", "submission"]);
  const [open, setOpen] = useState(false);
  // Closing a popover returns focus to its trigger; not when the reader left for the list.
  const isLeavingRef = useRef(false);
  const { id, criterion, severity } = segment;
  const style = CRITERION_STYLES[criterion ?? "uncategorized"];
  const label = criterion
    ? t("results:errors.openFix", {
        criterion: t(`submission:grading.criteria.${criterion}`),
        text: segment.content,
      })
    : t("results:errors.openFixUncategorized", { text: segment.content });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <span
          id={id}
          role="button"
          tabIndex={0}
          aria-label={label}
          className={cn(
            "cursor-pointer rounded px-0.5 transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
            style.highlightClass,
            isActive && style.activeHighlightClass
          )}
          onKeyDown={pressOnEnterOrSpace}
          onClick={(event) => {
            isLeavingRef.current = false;
            if (onSelect?.({ id, criterion })) event.preventDefault();
          }}
        >
          {segment.content}
        </span>
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        collisionPadding={12}
        className="w-80 max-w-[calc(100vw-1.5rem)] space-y-3 text-sm"
        onCloseAutoFocus={(event) => {
          if (isLeavingRef.current) event.preventDefault();
        }}
      >
        {shouldShowSeverityBadge(severity) && (
          <Badge className={getSeverityBadgeClass(severity)}>
            {t(`results:severity.${severity}`)}
          </Badge>
        )}
        <div className="space-y-0.5">
          <p className="text-xs leading-4.5 font-semibold text-muted-foreground">
            {t("results:errors.original")}
          </p>
          <p lang="en" className="break-words text-danger-soft-foreground line-through">
            {segment.content}
          </p>
        </div>
        <div className="space-y-0.5">
          <p className="text-xs leading-4.5 font-semibold text-muted-foreground">
            {t("results:errors.fix")}
          </p>
          <p lang="en" className="font-semibold break-words text-success-soft-foreground">
            {segment.correction}
          </p>
        </div>
        {segment.explanation && (
          <p className="border-t pt-3 text-[0.8125rem] leading-5 text-muted-foreground">
            {segment.explanation}
          </p>
        )}
        {criterion && onShowInList && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => {
              isLeavingRef.current = true;
              setOpen(false);
              onShowInList({ id, criterion });
            }}
          >
            {t("results:errors.viewInList")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
