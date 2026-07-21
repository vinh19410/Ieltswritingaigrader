---
phase: 2
title: "Inline Annotation Component"
status: complete
priority: P1
effort: "2h"
dependencies: []
---

# Phase 2: Inline Annotation Component

## Overview

Create `essay-annotation-view.tsx` — a standalone component that takes an essay string and an array of `GrammarError[]` errors, renders the essay as annotated spans, and shows correction + explanation in a shadcn Popover on click/focus. No library dependency — custom split-and-slice (~50 LOC logic).

## Requirements

- Functional: highlight erroneous substrings inline; Popover shows correction (green) + explanation; gracefully skip annotations whose text substring is not found.
- Non-functional: accessible (aria-invalid, aria-describedby); Popover works on mobile (click/tap); no external annotation library.

## Architecture

```
EssayAnnotationView
  props: { content: string; errors: GrammarError[] }

buildAnnotatedSegments(content, errors):
  → flatten all examples into [{text, correction, explanation}]
  → sort by first occurrence index in essay (left to right)
  → slice content into [TextSegment | AnnotatedSegment]
  → skip if substring not found (warn in dev)

render:
  segments.map → plain <span> for text | annotated <span> + Popover for errors
```

`GrammarError` is already in contracts:
```ts
// packages/contracts/src/grading-contracts.ts
grammarErrorSchema = { category, count, examples: [{text, correction, explanation}] }
```

## Related Code Files

- Create: `apps/web/src/app/components/essay-annotation-view.tsx`

## Implementation Steps

1. Create `apps/web/src/app/components/essay-annotation-view.tsx`.

2. Write `buildAnnotatedSegments` utility function:
```ts
type TextSegment = { kind: 'text'; content: string }
type AnnotatedSegment = { kind: 'annotation'; content: string; correction: string; explanation: string }
type Segment = TextSegment | AnnotatedSegment

// Normalize text for matching: collapse paragraph separators and trim
function normalize(s: string) { return s.replace(/\n\n/g, ' ').replace(/\s+/g, ' ').trim() }

function buildAnnotatedSegments(content: string, errors: GrammarError[]): Segment[] {
  // Flatten all examples — keep ALL (no dedup by text key; same phrase may appear with different corrections)
  const examples = errors.flatMap(e => e.examples)
  const normalizedContent = normalize(content)

  // Find first occurrence of each example in normalized content, starting after previous cursor
  // Use a greedy left-to-right scan (sorted by first match index)
  const positioned: Array<{ text: string; correction: string; explanation: string; idx: number }> = []
  let searchFrom = 0
  for (const ex of examples) {
    const normText = normalize(ex.text)
    const idx = normalizedContent.indexOf(normText, searchFrom)
    if (idx === -1) {
      if (process.env.NODE_ENV === 'development') console.warn(`[annotation] not found: "${ex.text}"`)
      continue
    }
    positioned.push({ text: normText, correction: ex.correction, explanation: ex.explanation, idx })
  }
  // Sort left-to-right so overlap detection is simple
  positioned.sort((a, b) => a.idx - b.idx)

  // Slice normalized content into segments
  const segments: Segment[] = []
  let cursor = 0
  for (const ex of positioned) {
    if (ex.idx < cursor) continue  // skip overlap
    if (ex.idx > cursor) segments.push({ kind: 'text', content: normalizedContent.slice(cursor, ex.idx) })
    segments.push({ kind: 'annotation', content: ex.text, correction: ex.correction, explanation: ex.explanation })
    cursor = ex.idx + ex.text.length
  }
  if (cursor < normalizedContent.length) segments.push({ kind: 'text', content: normalizedContent.slice(cursor) })
  return segments
}
```

> **Note:** Uses normalized content (paragraph separators collapsed to spaces) to handle cross-section boundary phrases. The annotation view renders normalized text — not the original multi-section layout. This is acceptable for a read-only feedback view.

3. Render component using shadcn `Popover` + `PopoverTrigger` + `PopoverContent`:
```tsx
export function EssayAnnotationView({ content, errors }: { content: string; errors: GrammarError[] }) {
  const segments = useMemo(() => buildAnnotatedSegments(content, errors), [content, errors])

  return (
    <p className="text-sm whitespace-pre-wrap leading-relaxed">
      {segments.map((seg, i) =>
        seg.kind === 'text' ? (
          <span key={i}>{seg.content}</span>
        ) : (
          <Popover key={i}>
            <PopoverTrigger asChild>
              <span
                className="underline decoration-wavy decoration-destructive cursor-pointer"
                aria-invalid="true"
                aria-describedby={`annotation-${i}`}
              >
                {seg.content}
              </span>
            </PopoverTrigger>
            <PopoverContent className="w-72 text-sm space-y-2" id={`annotation-${i}`}>
              <div className="font-mono text-destructive line-through">{seg.content}</div>
              <div className="font-mono text-green-600">→ {seg.correction}</div>
              <div className="text-muted-foreground">{seg.explanation}</div>
            </PopoverContent>
          </Popover>
        )
      )}
    </p>
  )
}
```

4. Keep file under 100 LOC. If `errors` is empty or all substrings miss, render plain `<p>` (no Popovers).

5. Run `pnpm run typecheck` after creation.

## Success Criteria

- [x] Component renders essay text as annotated spans
- [x] Clicking/tapping an error span opens Popover with correction + explanation
- [x] Non-matching substrings are skipped gracefully (no crash)
- [x] Overlapping annotations don't cause duplicate text rendering
- [x] `aria-invalid` + `aria-describedby` present on error spans
- [x] File under 100 LOC
- [x] TypeScript compiles clean

## Risk Assessment

Medium — substring matching is fragile if essay has smart quotes or extra whitespace vs AI output. Mitigation: trim both sides before `indexOf`; log dev warning on miss.
