---
phase: 1
title: "Update annotation style and popover content"
status: pending
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Update annotation style and popover content

## Overview

Two targeted edits to `apps/web/src/app/components/essay-annotation-view.tsx` — change the error highlight from wavy underline to red background, and restructure the Popover so the corrected text is the most prominent element.

## Requirements

- Functional: error spans visually stand out via red background; Popover shows corrected text in a clear "Gợi ý sửa" block before the explanation.
- Non-functional: no new dependencies; accessibility attributes (`aria-invalid`, `aria-describedby`) unchanged; file stays under 100 LOC.

## Related Code Files

- Modify: `apps/web/src/app/components/essay-annotation-view.tsx`

## Implementation Steps

### 1. Change highlight style (line 67)

Current:
```tsx
className="underline decoration-wavy decoration-destructive cursor-pointer"
```

Replace with red background + rounded pill, slightly darker text so it reads cleanly:
```tsx
className="bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300 rounded px-0.5 cursor-pointer"
```

This uses Tailwind utility classes already available in the project (no new config needed).

### 2. Restructure Popover content (lines 74–79)

Current layout:
```tsx
<PopoverContent className="w-72 text-sm space-y-2" id={`annotation-${i}`}>
  <div className="font-mono text-destructive line-through">{seg.content}</div>
  <div className="font-mono text-green-600">→ {seg.correction}</div>
  <div className="text-muted-foreground">{seg.explanation}</div>
</PopoverContent>
```

Replace with a layout that puts the suggested correction first and most prominently, with the original error struck through below it:
```tsx
<PopoverContent className="w-80 text-sm space-y-3" id={`annotation-${i}`}>
  {/* Suggested correction — most prominent */}
  <div className="space-y-1">
    <div className="text-xs font-semibold text-green-700 dark:text-green-400 uppercase tracking-wide">
      Gợi ý sửa
    </div>
    <div className="font-medium text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30 rounded px-2 py-1">
      {seg.correction}
    </div>
  </div>
  {/* Original error */}
  <div className="space-y-1">
    <div className="text-xs font-semibold text-destructive uppercase tracking-wide">
      Câu gốc
    </div>
    <div className="text-muted-foreground line-through text-xs">{seg.content}</div>
  </div>
  {/* Explanation */}
  {seg.explanation && (
    <div className="text-muted-foreground border-t pt-2 text-xs">{seg.explanation}</div>
  )}
</PopoverContent>
```

### 3. Widen popover

Change `w-72` → `w-80` to give the correction block breathing room (done in step 2 above).

### 4. Typecheck

```bash
cd /Users/vinhtran/Documents/project/personal/Ieltswritingaigrader && pnpm run typecheck
```

## Success Criteria

- [ ] Error spans render with red background (no wavy underline)
- [ ] Popover shows "Gợi ý sửa" correction block at top in green
- [ ] Original error text shown struck-through below
- [ ] Explanation shown last, separated by a border
- [ ] `aria-invalid` + `aria-describedby` unchanged
- [ ] TypeScript compiles clean
- [ ] File under 100 LOC

## Risk Assessment

Low — pure visual/layout change; no logic or contract changes. Dark mode colours use `/40` and `/30` opacity variants which Tailwind generates from existing config.
