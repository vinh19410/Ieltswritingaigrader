---
phase: 5
title: "Score Delta Comparison UI"
status: complete
priority: P2
effort: "1.5h"
dependencies: [1, 3]
---

# Phase 5: Score Delta Comparison UI

## Overview

Create `score-delta-card.tsx` that shows before/after band scores when `previousGradingResult` is available. Displayed as a card above the score overview on the results page, only visible after a revision. Shows ↑/↓/= delta per criterion and overall band with color coding.

## Requirements

- Functional: visible only when `previousGradingResult` is non-null; shows delta for overallBand, TA, CC, LR, GRA; color-coded (green ↑, red ↓, gray =).
- Non-functional: responsive — vertical stacking on mobile, two-column on md+.

## Related Code Files

- Create: `apps/web/src/app/components/score-delta-card.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx` (mount delta card)

## Implementation Steps

1. Create `apps/web/src/app/components/score-delta-card.tsx`.

2. Write a `DeltaBadge` helper component:
```tsx
function DeltaBadge({ delta }: { delta: number }) {
  if (delta > 0) return <span className="text-green-600 font-bold">↑{delta.toFixed(1)}</span>
  if (delta < 0) return <span className="text-destructive font-bold">↓{Math.abs(delta).toFixed(1)}</span>
  return <span className="text-muted-foreground font-bold">—</span>
}
```

3. Write `ScoreDeltaCard` component. Include `useTranslation` hook — `t` is not in scope otherwise:
```tsx
interface ScoreDeltaCardProps {
  previous: GradingResult
  current: GradingResult
}

export function ScoreDeltaCard({ previous, current }: ScoreDeltaCardProps) {
  const { t } = useTranslation('common')  // ← required; t is not auto-imported

  const criteria = [
    { label: t('grading.criteria.overall'), prev: previous.overallBand, curr: current.overallBand },
    { label: t('grading.criteria.taskResponse'), prev: previous.taskResponse.band, curr: current.taskResponse.band },
    { label: t('grading.criteria.coherence'), prev: previous.coherenceCohesion.band, curr: current.coherenceCohesion.band },
    { label: t('grading.criteria.lexical'), prev: previous.lexicalResource.band, curr: current.lexicalResource.band },
    { label: t('grading.criteria.grammar'), prev: previous.grammaticalRange.band, curr: current.grammaticalRange.band },
  ]

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-primary" />
          {t('grading.revisionComparison')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {criteria.map(({ label, prev, curr }) => (
            <div key={label} className="text-center space-y-1">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="text-sm tabular-nums">
                <span className="text-muted-foreground">{prev.toFixed(1)}</span>
                <span className="mx-1 text-muted-foreground">→</span>
                <span className="font-bold">{curr.toFixed(1)}</span>
              </div>
              <DeltaBadge delta={+(curr - prev).toFixed(1)} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
```

4. In `GradingResults.tsx`, mount `ScoreDeltaCard` at the top (before score overview) when `previousResult` is non-null:
```tsx
{previousResult && (
  <ScoreDeltaCard previous={previousResult} current={result} />
)}
```

5. Add i18n keys to `apps/web/src/i18n/locales/en/common.json` and `vi/common.json` (not `submission.json` — `GradingResults` reads grading keys from the `common` namespace):
- `grading.revisionComparison`: EN `"Score Comparison (After Revision)"` / VI `"So sánh điểm (sau khi sửa bài)"`
- `grading.criteria.overall`: EN `"Overall"` / VI `"Tổng điểm"`
- `grading.criteria.taskResponse`: EN `"Task Response"` / VI `"Đáp ứng yêu cầu"`
- `grading.criteria.coherence`: EN `"Coherence"` / VI `"Liên kết"`
- `grading.criteria.lexical`: EN `"Lexical"` / VI `"Từ vựng"`
- `grading.criteria.grammar`: EN `"Grammar"` / VI `"Ngữ pháp"`

<!-- Updated: Validation Session 1 - criterion labels replaced with i18n keys -->

6. Run typecheck.

## Success Criteria

- [x] Delta card hidden on first submission (no previousResult)
- [x] Delta card visible after revision with correct before/after values
- [x] Green ↑ for improvement, red ↓ for regression, — for no change
- [x] Responsive: vertical stack on mobile, 5-column grid on md+
- [x] i18n keys added for both languages
- [x] TypeScript compiles clean

## Risk Assessment

Low — pure additive UI component. No API changes needed. Delta computed in component render from two already-available store values.
