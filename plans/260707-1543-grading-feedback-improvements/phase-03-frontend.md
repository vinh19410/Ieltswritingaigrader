---
phase: 03
title: Update frontend components
status: pending
---

# Phase 03 — Update Frontend Components

Depends on: Phase 01 (contracts), Phase 02 (API prompts)

## Files to Modify

1. `apps/web/src/app/components/grading-results-inline-errors-section.tsx`
2. `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx`
3. `apps/web/src/app/components/grading-sub-criteria-grid.tsx`

---

## 1. grading-results-inline-errors-section.tsx

### Goal
Render `instructorGuidance` (amber/italic) and `ieltsSuggestion` (green) below the existing `explanation` field in `InlineErrorItem`.

### Change in `InlineErrorItem`

Current render order (inside the `div.min-w-0.flex-1.space-y-2`):
1. Original text (strikethrough) + "not found" badge
2. Correction (green)
3. Explanation (muted)
4. Category (muted xs)

New render order — add after explanation, before category:
```tsx
{item.instructorGuidance && (
  <p className="break-words text-xs leading-relaxed text-amber-700 dark:text-amber-400 italic">
    {item.instructorGuidance}
  </p>
)}
{item.ieltsSuggestion && (
  <p className="break-words text-xs leading-relaxed text-emerald-700 dark:text-emerald-400">
    {item.ieltsSuggestion}
  </p>
)}
```

### Type reference

`EssayAnnotationItem` is defined in `essay-annotation-view.tsx`. It is built from `GrammarErrorExample` (contracts). Since contracts now have the optional fields, the annotation item will carry them through — verify that `createEssayAnnotationModel` passes `instructorGuidance` and `ieltsSuggestion` from each error example into the annotation item. If not, update `essay-annotation-view.tsx` to copy these fields.

---

## 2. grading-full-essay-rewrite-section.tsx

### Goal
Render a 2×2 `upgradedBands` grid + word count above the essay text when those fields are present.

### New component — `UpgradedBandsGrid`

Add inside the file (not exported):

```tsx
const REWRITE_CRITERION_COLORS: Record<string, string> = {
  taskResponse: "border-l-blue-400",
  coherenceCohesion: "border-l-purple-400",
  lexicalResource: "border-l-amber-400",
  grammaticalRange: "border-l-red-400",
};

const REWRITE_CRITERION_LABELS: Record<string, string> = {
  taskResponse: "Task Response",
  coherenceCohesion: "Coherence & Cohesion",
  lexicalResource: "Lexical Resource",
  grammaticalRange: "Grammatical Range",
};

function UpgradedBandsGrid({
  upgradedBands,
  wordCount,
}: {
  upgradedBands: { taskResponse: number; coherenceCohesion: number; lexicalResource: number; grammaticalRange: number };
  wordCount?: number;
}) {
  const entries = Object.entries(upgradedBands) as [string, number][];
  return (
    <div className="rounded-md border bg-muted/20 p-3 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {entries.map(([key, band]) => (
          <div
            key={key}
            className={cn(
              "flex items-center justify-between gap-2 rounded-md bg-background px-3 py-2 border-l-4",
              REWRITE_CRITERION_COLORS[key] ?? "border-l-gray-400"
            )}
          >
            <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
              {REWRITE_CRITERION_LABELS[key] ?? key}
            </span>
            <span className="shrink-0 text-sm font-bold tabular-nums">
              {band.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
      {wordCount && (
        <p className="text-xs text-muted-foreground text-right">
          {wordCount} words
        </p>
      )}
    </div>
  );
}
```

### Render in `GradingFullEssayRewriteSection`

Import `cn` from `./ui/utils` if not already imported.

In the `fullEssayRewrite && (...)` block, render `UpgradedBandsGrid` before `HighlightedRewrite`:

```tsx
{fullEssayRewrite && (
  <>
    {upgradedBands && (
      <UpgradedBandsGrid upgradedBands={upgradedBands} wordCount={wordCount} />
    )}
    <HighlightedRewrite
      fullEssayRewrite={fullEssayRewrite}
      collocations={collocations}
    />
  </>
)}
```

### Data wiring

`upgradedBands` and `wordCount` come from either:
- Cached data (`data?.upgradedBands`, `data?.wordCount`) from the `useQuery` response
- There's no cached path in `GradingResult` for these fields — the rewrite API call fetches them fresh

Update the existing variable assignments to expose these:
```ts
const upgradedBands = hasCachedData ? undefined : data?.upgradedBands;
const wordCount = hasCachedData ? undefined : data?.wordCount;
```

---

## 3. grading-sub-criteria-grid.tsx

### Goal
Replace the score-based background color (`getScoreClassName`) with a criterion-identity left-border. Score badge keeps green/amber/red.

### Import criterion styles

Add import at top:
```tsx
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
```

### Refactor `getScoreClassName` → score badge only

Keep `getScoreClassName` but rename to `getScoreBadgeClassName` to make intent clear — it only styles the score badge, not the row.

### Add `getCriterionBorderClass`

```ts
const CRITERION_KEY_MAP: Record<string, keyof typeof CRITERION_STYLES> = {
  // Task Response sub-criteria
  relevanceToPrompt: "taskResponse",
  keyDataSelection: "taskResponse",
  depthOfIdeas: "taskResponse",
  appropriatenessOfFormat: "taskResponse",
  dataAccuracy: "taskResponse",
  positionClarity: "taskResponse",
  ideaDevelopment: "taskResponse",
  exampleQuality: "taskResponse",
  wordCount: "taskResponse",
  // Coherence & Cohesion
  logicalOrganization: "coherenceCohesion",
  introductionAndConclusion: "coherenceCohesion",
  cohesiveDevices: "coherenceCohesion",
  paragraphing: "coherenceCohesion",
  // Lexical Resource
  vocabularyRange: "lexicalResource",
  lexicalAccuracy: "lexicalResource",
  spellingAndWordFormation: "lexicalResource",
  // Grammatical Range
  sentenceStructureVariety: "grammaticalRange",
  grammarAccuracy: "grammaticalRange",
  punctuationUsage: "grammaticalRange",
};

function getCriterionBorderClass(key: string): string {
  const criterion = CRITERION_KEY_MAP[key];
  if (!criterion) return "border-l-gray-300 dark:border-l-gray-600";
  const style = CRITERION_STYLES[criterion];
  // Extract border color from buttonClass (e.g. "bg-blue-100 border-blue-400 ...")
  const borderMatch = style.buttonClass.match(/border-([a-z]+-\d+)/);
  if (!borderMatch) return "border-l-gray-300 dark:border-l-gray-600";
  return `border-l-${borderMatch[1]}`;
}
```

**Note:** Since Tailwind uses static class detection, the border-left colors must use a safe-list or be written as complete strings. A simpler approach is a direct lookup:

```ts
const CRITERION_BORDER_CLASS: Record<keyof typeof CRITERION_STYLES, string> = {
  taskResponse: "border-l-blue-400",
  coherenceCohesion: "border-l-purple-400",
  lexicalResource: "border-l-amber-400",
  grammaticalRange: "border-l-red-400",
  uncategorized: "border-l-gray-400",
};

function getCriterionBorderClass(key: string): string {
  const criterion = CRITERION_KEY_MAP[key];
  return criterion ? (CRITERION_BORDER_CLASS[criterion] ?? "border-l-gray-300") : "border-l-gray-300";
}
```

### Update row rendering

**Before:**
```tsx
<div key={key} className="flex items-center justify-between gap-3 rounded-md bg-background px-3 py-2">
  <span className="min-w-0 text-sm font-medium text-muted-foreground">
    {formatSubCriteriaLabel(key)}
  </span>
  <span className={cn("shrink-0 rounded-md border px-2 py-0.5 text-sm font-bold tabular-nums", getScoreClassName(score))}>
    {score.toFixed(1)}
  </span>
</div>
```

**After:**
```tsx
<div key={key} className={cn("flex items-center justify-between gap-3 rounded-md bg-background px-3 py-2 border-l-4", getCriterionBorderClass(key))}>
  <span className="min-w-0 text-sm font-medium text-muted-foreground">
    {formatSubCriteriaLabel(key)}
  </span>
  <span className={cn("shrink-0 rounded-md border px-2 py-0.5 text-sm font-bold tabular-nums", getScoreBadgeClassName(score))}>
    {score.toFixed(1)}
  </span>
</div>
```

---

## essay-annotation-view.tsx check

Before implementing Phase 03, verify that `EssayAnnotationItem` (in `essay-annotation-view.tsx`) carries through `instructorGuidance` and `ieltsSuggestion` from `GrammarErrorExample`. If missing, add these optional fields to `EssayAnnotationItem` and copy them when building annotation items.

---

## Validation

- `pnpm typecheck` must pass
- `pnpm check` (lint) must pass
- Visually verify in browser:
  - Inline error panel: amber italic guidance + green suggestion lines visible per error
  - Rewrite card: 2×2 band grid with left-border colors renders above essay text
  - Sub-criteria grid: each row has colored left-border matching inline error panel tab colors
