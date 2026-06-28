---
phase: 1
title: "Refactor Common Errors card to summary-only"
status: completed
effort: "30m"
dependencies: []
---

# Phase 1: Refactor Common Errors card to summary-only

## Overview

Strip the per-example detail block (original text / correction / explanation) from the Common Errors section in `GradingResults.tsx`, leaving only category name + instance count badge. The same detail is already accessible via inline annotation popovers in `EssayAnnotationView`.

## Related Code Files

- Modify: `apps/web/src/app/components/GradingResults.tsx`

## Architecture

**Before** — Common Errors card renders a full example block per error category:
```
[Category name]  [3 lỗi badge]
  ✕ <original text>  (line-through)
  → <correction>
  <explanation>
```

**After** — summary list only:
```
[Category name]  [3 lỗi badge]
```

No new components. No data-model changes. Pure JSX simplification.

## Implementation Steps

1. Open `apps/web/src/app/components/GradingResults.tsx`
2. Locate the `{/* Common Errors */}` section (~line 202)
3. Inside the `result.errors.map(...)`, remove the `<div className="space-y-2">` block that renders `errorCat.examples.slice(0, 2).map(...)` (lines ~217–231)
4. Keep the outer `<div className="border rounded-lg p-4">` with category heading and badge
5. Run `pnpm -F web typecheck` to verify no TS errors

## Success Criteria

- [ ] Common Errors card shows only category name + count badge — no examples block
- [ ] Inline annotation popovers still work (no regression)
- [ ] TypeScript compiles without errors

## Risk Assessment

Low. Change is purely subtractive JSX — no logic, no data changes, no new dependencies.
