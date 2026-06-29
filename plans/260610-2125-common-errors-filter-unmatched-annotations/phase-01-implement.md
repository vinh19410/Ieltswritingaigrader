---
phase: 1
title: "Filter Common Errors to unmatched-only"
status: pending
priority: P2
effort: "1h"
dependencies: []
---

# Phase 1: Filter Common Errors to unmatched-only

## Overview

Extract the "did this example match?" logic from `essay-annotation-view.tsx` into a shared utility, then use it in `GradingResults.tsx` to filter the Common Errors list before rendering — hiding categories where every example was successfully matched inline.

## Requirements

- Functional: Common Errors card only shows categories that have ≥1 unmatched example
- Functional: If `essayContent` is absent (no essay shown), show all errors as before (no regression)
- Non-functional: no new dependencies; pure logic extraction; <200 LOC total change

## Architecture

### Current state

`buildAnnotatedSegments` in `essay-annotation-view.tsx` runs the match logic but discards the miss information — it just skips unmatched examples with a `console.warn`.

### Target state

1. Extract a pure `getUnmatchedErrors(content, errors): GrammarError[]` util that returns only the error categories with ≥1 unmatched example.
2. Call it in `GradingResults.tsx` to filter `result.errors` before the Common Errors render block.

### Match logic (mirrors `buildAnnotatedSegments`)

```ts
function normalize(s: string) {
  return s.replace(/\n\n/g, ' ').replace(/\s+/g, ' ').trim();
}

export function getUnmatchedErrors(content: string, errors: GrammarError[]): GrammarError[] {
  const normalizedContent = normalize(content);
  return errors.filter(cat =>
    cat.examples.some(ex => normalizedContent.indexOf(normalize(ex.text)) === -1)
  );
}
```

No sequential `searchFrom` tracking needed here — we only care whether an example text exists anywhere in the content, not exact left-to-right ordering.

## Related Code Files

- Modify: `apps/web/src/app/components/essay-annotation-view.tsx` — export `normalize` or add `getUnmatchedErrors` as exported util
- Modify: `apps/web/src/app/components/GradingResults.tsx` — import and use `getUnmatchedErrors` to filter before rendering Common Errors

> Keep both functions in `essay-annotation-view.tsx` — it already owns the match logic. No new file needed (KISS/YAGNI).

## Implementation Steps

1. **Open `essay-annotation-view.tsx`**
   - Make `normalize` exported: `export function normalize(s: string) { ... }`
   - Add below it:
     ```ts
     export function getUnmatchedErrors(content: string, errors: GrammarError[]): GrammarError[] {
       const nc = normalize(content);
       return errors.filter(cat =>
         cat.examples.some(ex => nc.indexOf(normalize(ex.text)) === -1)
       );
     }
     ```

2. **Open `GradingResults.tsx`**
   - Import `getUnmatchedErrors` from `./essay-annotation-view`
   - In the `{/* Common Errors */}` block (~line 202), derive the filtered list:
     ```tsx
     const visibleErrors = essayContent
       ? getUnmatchedErrors(essayContent, result.errors)
       : result.errors;
     ```
   - Replace `result.errors.length > 0` guard with `visibleErrors.length > 0`
   - Replace `result.errors.map(...)` with `visibleErrors.map(...)`

3. **Run typecheck**
   ```bash
   pnpm -F web typecheck
   ```

## Success Criteria

- [ ] Common Errors card is hidden when all error examples were matched inline
- [ ] Common Errors card shows only categories with ≥1 unmatched example when essay is present
- [ ] When `essayContent` is absent, Common Errors shows all errors (no regression)
- [ ] `pnpm -F web typecheck` passes with no errors
- [ ] Inline annotation popovers unaffected

## Risk Assessment

**Low.** Pure additive — `getUnmatchedErrors` is new logic; existing annotation render path unchanged. The `essayContent` guard ensures the fallback path keeps showing all errors for non-essay views (e.g. `submission-detail-view.tsx` where `essayContent` may be undefined).

## Security Considerations

None — client-side string matching on already-loaded essay content.
