import { useMemo } from "react";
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
  getSeverityBadgeLabel,
  parseErrorSeverity,
  shouldShowSeverityBadge,
} from "./grading-error-severity";
import { Badge } from "./ui/badge";
import { ANNOTATION_SCROLL_MARGIN_CLASS } from "./grading-results-sticky-header";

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

interface EssayAnnotationViewProps {
  content: string;
  errors: GrammarError[];
  model?: EssayAnnotationModel;
  idPrefix?: string;
  activeAnnotationId?: string | null;
  onAnnotationSelect?: (annotation: { id: string; criterion?: InlineErrorCriterion }) => void;
}

export function EssayAnnotationView({
  content,
  errors,
  model,
  idPrefix,
  activeAnnotationId,
  onAnnotationSelect,
}: EssayAnnotationViewProps) {
  const generatedModel = useMemo(
    () => createEssayAnnotationModel(content, errors, idPrefix),
    [content, errors, idPrefix]
  );
  const annotationModel = model ?? generatedModel;

  return (
    <p className="text-sm whitespace-pre-wrap leading-relaxed break-words">
      {annotationModel.segments.map((seg, i) =>
        seg.kind === "text" ? (
          <span key={`text-${i}`}>{seg.content}</span>
        ) : (
          <Popover key={seg.id}>
            <PopoverTrigger asChild>
              <span
                id={seg.id}
                className={cn(
                  ANNOTATION_SCROLL_MARGIN_CLASS,
                  "rounded px-0.5 cursor-pointer transition",
                  // default highlight color based on criterion
                  seg.criterion
                    ? CRITERION_STYLES[seg.criterion].highlightClass
                    : CRITERION_STYLES.uncategorized.highlightClass,
                  // active state
                  activeAnnotationId === seg.id && (
                    seg.criterion
                      ? CRITERION_STYLES[seg.criterion].activeHighlightClass
                      : CRITERION_STYLES.uncategorized.activeHighlightClass
                  )
                )}
                aria-invalid="true"
                aria-describedby={`${seg.id}-details`}
                onClick={() => onAnnotationSelect?.({ id: seg.id, criterion: seg.criterion })}
              >
                {seg.content}
              </span>
            </PopoverTrigger>
            <PopoverContent className="w-80 text-sm space-y-3" id={`${seg.id}-details`}>
              {shouldShowSeverityBadge(seg.severity) && (
                <div className="flex items-center gap-2">
                  <Badge
                    className={cn(
                      "h-5 justify-center px-1.5 text-[10px] font-bold capitalize",
                      getSeverityBadgeClass(seg.severity)
                    )}
                    title={seg.severity}
                  >
                    {getSeverityBadgeLabel(seg.severity)}
                  </Badge>
                </div>
              )}
              <div className="space-y-1">
                <div className="text-xs font-semibold text-green-700 dark:text-green-400 uppercase tracking-wide">
                  Gợi ý sửa
                </div>
                <div className="font-medium text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30 rounded px-2 py-1">
                  {seg.correction}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-destructive uppercase tracking-wide">
                  Câu gốc
                </div>
                <div className="text-muted-foreground line-through text-xs">{seg.content}</div>
              </div>
              {seg.explanation && (
                <div className="text-muted-foreground border-t pt-2 text-xs">{seg.explanation}</div>
              )}
            </PopoverContent>
          </Popover>
        )
      )}
    </p>
  );
}
