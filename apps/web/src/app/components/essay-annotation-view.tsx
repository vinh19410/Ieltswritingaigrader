import { useMemo } from "react";
import type { GrammarError } from "@writebuddy/contracts";
import { cn } from "./ui/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export type EssayAnnotationItem = {
  id: string;
  category: string;
  categoryIndex: number;
  exampleIndex: number;
  text: string;
  correction: string;
  explanation: string;
  matched: boolean;
};

type TextSegment = { kind: "text"; content: string };
type AnnotatedSegment = {
  kind: "annotation";
  id: string;
  content: string;
  correction: string;
  explanation: string;
};
export type EssayAnnotationSegment = TextSegment | AnnotatedSegment;

export type EssayAnnotationModel = {
  segments: EssayAnnotationSegment[];
  items: EssayAnnotationItem[];
  matchedCount: number;
  unmatchedCount: number;
};

export function normalize(s: string): string {
  return s.replace(/\n\n/g, " ").replace(/\s+/g, " ").trim();
}

function toAnnotationId(idPrefix: string, categoryIndex: number, exampleIndex: number): string {
  const safePrefix = idPrefix.replace(/[^A-Za-z0-9_-]/g, "") || "essay";
  return `${safePrefix}-annotation-${categoryIndex}-${exampleIndex}`;
}

export function createEssayAnnotationModel(
  content: string,
  errors: GrammarError[],
  idPrefix = "essay"
): EssayAnnotationModel {
  const normalizedContent = normalize(content);
  const items: EssayAnnotationItem[] = [];
  const candidates: Array<{ item: EssayAnnotationItem; content: string; idx: number; order: number }> = [];
  let itemOrder = 0;

  errors.forEach((errorCategory, categoryIndex) => {
    errorCategory.examples.forEach((example, exampleIndex) => {
      const normalizedText = normalize(example.text);
      const item: EssayAnnotationItem = {
        id: toAnnotationId(idPrefix, categoryIndex, exampleIndex),
        category: errorCategory.category,
        categoryIndex,
        exampleIndex,
        text: example.text,
        correction: example.correction,
        explanation: example.explanation,
        matched: false,
      };

      items.push(item);

      if (normalizedText) {
        let searchFrom = 0;
        let idx = normalizedContent.indexOf(normalizedText, searchFrom);

        while (idx !== -1) {
          candidates.push({ item, content: normalizedText, idx, order: itemOrder });
          searchFrom = idx + normalizedText.length;
          idx = normalizedContent.indexOf(normalizedText, searchFrom);
        }
      }

      itemOrder += 1;
    });
  });

  candidates.sort((a, b) => a.idx - b.idx || b.content.length - a.content.length || a.order - b.order);

  const positioned: Array<{ item: EssayAnnotationItem; content: string; idx: number }> = [];
  const assignedIds = new Set<string>();
  const occupiedRanges: Array<{ start: number; end: number }> = [];

  for (const candidate of candidates) {
    if (assignedIds.has(candidate.item.id)) continue;

    const start = candidate.idx;
    const end = candidate.idx + candidate.content.length;
    const overlaps = occupiedRanges.some((range) => start < range.end && end > range.start);
    if (overlaps) continue;

    candidate.item.matched = true;
    assignedIds.add(candidate.item.id);
    occupiedRanges.push({ start, end });
    positioned.push({ item: candidate.item, content: candidate.content, idx: candidate.idx });
  }

  positioned.sort((a, b) => a.idx - b.idx);

  const segments: EssayAnnotationSegment[] = [];
  let cursor = 0;

  for (const entry of positioned) {
    if (entry.idx > cursor) {
      segments.push({ kind: "text", content: normalizedContent.slice(cursor, entry.idx) });
    }

    segments.push({
      kind: "annotation",
      id: entry.item.id,
      content: entry.content,
      correction: entry.item.correction,
      explanation: entry.item.explanation,
    });
    cursor = entry.idx + entry.content.length;
  }

  if (cursor < normalizedContent.length) {
    segments.push({ kind: "text", content: normalizedContent.slice(cursor) });
  }

  const matchedCount = items.filter((item) => item.matched).length;
  return {
    segments,
    items,
    matchedCount,
    unmatchedCount: items.length - matchedCount,
  };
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
}

export function EssayAnnotationView({
  content,
  errors,
  model,
  idPrefix,
  activeAnnotationId,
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
                  "scroll-mt-24 bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 rounded px-0.5 cursor-pointer transition",
                  activeAnnotationId === seg.id &&
                    "bg-yellow-100 text-red-900 ring-2 ring-primary ring-offset-2 ring-offset-background dark:bg-yellow-900/50 dark:text-yellow-50"
                )}
                aria-invalid="true"
                aria-describedby={`${seg.id}-details`}
              >
                {seg.content}
              </span>
            </PopoverTrigger>
            <PopoverContent className="w-80 text-sm space-y-3" id={`${seg.id}-details`}>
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
