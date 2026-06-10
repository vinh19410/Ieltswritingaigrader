import { useMemo } from "react";
import type { GrammarError } from "@writebuddy/contracts";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type TextSegment = { kind: 'text'; content: string }
type AnnotatedSegment = { kind: 'annotation'; content: string; correction: string; explanation: string }
type Segment = TextSegment | AnnotatedSegment

export function normalize(s: string) {
  return s.replace(/\n\n/g, ' ').replace(/\s+/g, ' ').trim();
}

export function getUnmatchedErrors(content: string, errors: GrammarError[]): GrammarError[] {
  const nc = normalize(content);
  return errors.filter(cat =>
    cat.examples.some(ex => nc.indexOf(normalize(ex.text)) === -1)
  );
}

function buildAnnotatedSegments(content: string, errors: GrammarError[]): Segment[] {
  const examples = errors.flatMap((e) => e.examples);
  const normalizedContent = normalize(content);

  const positioned: Array<{ text: string; correction: string; explanation: string; idx: number }> = [];
  let searchFrom = 0;

  for (const ex of examples) {
    const normText = normalize(ex.text);
    const idx = normalizedContent.indexOf(normText, searchFrom);
    if (idx === -1) {
      if (process.env.NODE_ENV === 'development') console.warn(`[annotation] not found: "${ex.text}"`);
      continue;
    }
    positioned.push({ text: normText, correction: ex.correction, explanation: ex.explanation, idx });
    searchFrom = idx + normText.length;
  }

  positioned.sort((a, b) => a.idx - b.idx);

  const segments: Segment[] = [];
  let cursor = 0;

  for (const ex of positioned) {
    if (ex.idx < cursor) continue; // skip overlap
    if (ex.idx > cursor) segments.push({ kind: 'text', content: normalizedContent.slice(cursor, ex.idx) });
    segments.push({ kind: 'annotation', content: ex.text, correction: ex.correction, explanation: ex.explanation });
    cursor = ex.idx + ex.text.length;
  }

  if (cursor < normalizedContent.length) {
    segments.push({ kind: 'text', content: normalizedContent.slice(cursor) });
  }

  return segments;
}

interface EssayAnnotationViewProps {
  content: string;
  errors: GrammarError[];
}

export function EssayAnnotationView({ content, errors }: EssayAnnotationViewProps) {
  const segments = useMemo(() => buildAnnotatedSegments(content, errors), [content, errors]);

  return (
    <p className="text-sm whitespace-pre-wrap leading-relaxed">
      {segments.map((seg, i) =>
        seg.kind === 'text' ? (
          <span key={i}>{seg.content}</span>
        ) : (
          <Popover key={i}>
            <PopoverTrigger asChild>
              <span
                className="bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 rounded px-0.5 cursor-pointer"
                aria-invalid="true"
                aria-describedby={`annotation-${i}`}
              >
                {seg.content}
              </span>
            </PopoverTrigger>
            <PopoverContent className="w-80 text-sm space-y-3" id={`annotation-${i}`}>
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
