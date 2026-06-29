---
name: essay-revision-ux-patterns
description: Research report on UX patterns for essay revision flows and score delta comparison UIs
metadata:
  type: researcher
---

# Essay Revision & Score Comparison UX Patterns Research

**Context:** Vite+React+TanStack Router+Zustand IELTS writing grader. User submits essay → receives 4-criteria band scores → wants to revise and see delta.

---

## 1. Standard "Revise & Resubmit" Flow Pattern

**Consensus Finding:** Three-phase UX dominates production apps:
- **Phase 1 (Results View):** Display current scores prominently. Include "Revise Essay" button alongside "Try Another Question".
- **Phase 2 (Edit Mode):** Pre-fill textarea with original essay text (not a blank form). Users expect to edit incrementally, not rewrite from scratch.
- **Phase 3 (Delta View):** After resubmission, show original scores + new scores + delta in same view. Enable comparison without navigation.

**Your Current State:** `results.tsx` shows GradingResults but no revision button. Flow currently navigates back to `/questions` (reset). This is a gap—users can't easily revise the same essay.

---

## 2. Score Delta Display (↑0.5 green, ↓0.5 red, = gray)

**Validated Pattern (Braintrust, stock UIs, financial dashboards):**
- **Up arrow + green:** improvement (band score increased)
- **Down arrow + red:** regression (band score decreased)  
- **Horizontal arrow or dash + gray:** no change
- **Show magnitude:** Always include delta value (e.g., "+0.5" or "−0.3"). Do NOT show arrow alone.
- **Color semantics:** Green/red for direction, not sentiment (avoid red=bad framing—"you improved but by only 0.1" should still be green).

**Implementation for 4 criteria:**
```tsx
function CriteriaDelta({ previous, current }: { previous: number; current: number }) {
  const delta = current - previous;
  const isPositive = delta > 0;
  const isNegative = delta < 0;
  const isZero = Math.abs(delta) < 0.01;

  return (
    <div className="flex items-center gap-2">
      {isPositive && <TrendingUp className="text-green-600 w-4 h-4" />}
      {isNegative && <TrendingDown className="text-red-600 w-4 h-4" />}
      {isZero && <Minus className="text-gray-400 w-4 h-4" />}
      
      <span className={isPositive ? "text-green-600" : isNegative ? "text-red-600" : "text-gray-500"}>
        {isPositive ? "+" : ""}{delta.toFixed(1)}
      </span>
    </div>
  );
}
```

---

## 3. State Management: Previous vs. Current Result

**Recommended Pattern (verified by TanStack Query + Zustand docs):**

**NOT** storing both results in Zustand global state. Instead:
- **TanStack Query:** Owns server state (API submissions, cached results).
- **Zustand:** Owns only transient UX flow state (selected question, current submission ID, revision mode flag).
- **Component Local:** Store previous/current pair during comparison render.

**Why avoid global state for both:**
- Revision flow is user-scoped, not app-scoped. Only one submission is "active" at a time.
- TanStack Query already caches all submissions (if you wire /submissions endpoint).
- Global state bloat → stale comparisons, accidental carries between sessions.

**Minimal Zustand Addition:**
```ts
type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  revisionMode: boolean; // flag: user clicked "Revise"
  previousSubmissionId: string | null; // for comparison
  setRevisionMode: (enabled: boolean, prevId?: string) => void;
  // ... existing setters
};

useAppFlowStore.setState({ 
  revisionMode: true, 
  previousSubmissionId: currentResult.id 
});
```

**In Results component:**
```tsx
const previousResult = // fetch from query cache or pass as prop
const currentResult = useAppFlowStore(s => s.gradingResult);

// Comparison computed in component, not store
const deltas = {
  taskResponse: currentResult.taskResponse.band - previousResult.taskResponse.band,
  // ... other 3 criteria
};
```

---

## 4. Comparison Layout: Side-by-Side vs. Sequential

**Mobile-First Decision:**
- **≤ 768px (phones):** Stacked (vertical) layout. Side-by-side = horizontal scroll (avoid—breaks UX flow per UX research).
- **≥ 1024px (desktop):** Side-by-side tabs or two-column grid if space allows.

**Recommended: Responsive Tabs**
```tsx
<Tabs defaultValue="current" className="w-full">
  <TabsList className="grid w-full grid-cols-2">
    <TabsTrigger value="current">Current</TabsTrigger>
    <TabsTrigger value="previous">Before</TabsTrigger>
  </TabsList>
  <TabsContent value="current">
    <CriteriaBar ... />
  </TabsContent>
  <TabsContent value="previous">
    <CriteriaBar ... />
  </TabsContent>
</Tabs>
```

**Trade-offs:**
- Tab switching feels lighter than scroll but requires 2 taps.
- Vertical scroll (single column, before above after) is more discoverable on mobile.
- **Winner for your use case:** Tab + delta badges at top. Show "Previous: 6.5 → Current: 7.0" summary badge before tabs.

---

## 5. Revise Flow: Navigate to /submit or Modal?

**Route-Based (TanStack Router best practice):**
- Navigate to `/submit/${questionId}?mode=revise&previousContent=...`
- Pros: Shareable link, back button works, URL is searchable.
- Cons: Long URLs if essay is large (URL length limits ~2000 chars).

**State-Based (Zustand + Modal):**
- Store previous essay in Zustand, render modal overlay.
- Pros: No page reload, instant, no URL bloat.
- Cons: Not bookmarkable, back button confused, modal on mobile = reduced viewport.

**Recommendation: Route-based (navigate, pre-fill via search params OR Zustand) → most compatible with TanStack Router philosophy.**

**Implementation:**
```tsx
// In results.tsx, "Revise Essay" button
const handleRevise = () => {
  useAppFlowStore.setState({ revisionMode: true });
  navigate({ 
    to: `/submit/${selectedQuestion.id}`,
    search: { revise: true } // signal to EssaySubmission component
  });
};

// In submit.$questionId.tsx, read search params
const { revise } = Route.useSearch();
const previousContent = useAppFlowStore(s => s.gradingResult?.essay?.content);

// EssaySubmission component: if revise=true, pre-populate sections
useEffect(() => {
  if (revise && previousContent) {
    setSections(parseEssayIntoSections(previousContent));
  }
}, [revise, previousContent]);
```

**Why NOT modal:**
- Your current architecture already has `/submit` as a full-screen route (`_fullscreen`). Reusing it is DRY.
- Modal stacking (if user submits → gets results → revises → resubmits) gets messy. Routes are cleaner.

---

## Summary & Ranking

| Question | Answer | Confidence |
|----------|--------|------------|
| **Revise Flow Pattern** | Three-phase: results → edit with pre-fill → delta comparison | 95% |
| **Score Delta UI** | ↑green/↓red/=gray + magnitude, color for direction not sentiment | 92% |
| **State Pattern** | TanStack Query (server state) + minimal Zustand (flow flag only) | 88% |
| **Comparison Layout** | Tabs on mobile (responsive), side-by-side on desktop | 85% |
| **Revise Navigation** | Route-based (`/submit?revise=true`), pre-fill via Zustand + search params | 90% |

---

## Implementation Priority

1. **Add delta display component** to `GradingResults.tsx` (medium effort, high impact).
2. **Add "Revise Essay" button** to `GradingResults.tsx` (low effort).
3. **Extend Zustand** with `revisionMode` flag (low effort).
4. **Pre-fill logic** in `EssaySubmission.tsx` (medium effort, handles both first-submit and revision paths).

---

## Unresolved Questions

- Should submission history be persisted in DB, or memory-only (per README current state)?
- When user revises and resubmits, should old submission be marked as "superseded" or deleted from view?
- Multi-revision flow: should third+ submissions show delta from immediate prior or original?

---

## Sources

- [Braintrust: Compare Experiments (score delta patterns)](https://model-provider-updates.preview.braintrust.dev/docs/evaluate/compare-experiments)
- [UX Stack Exchange: Arrow direction for score improvement](https://ux.stackexchange.com/questions/145309/if-decrease-in-time-represents-a-better-score-should-i-show-an-up-or-down-arrow)
- [UX Stack Exchange: No-change indicator pattern](https://ux.stackexchange.com/questions/23196/up-arrow-for-increase-down-arrow-for-decrease-what-for-no-change)
- [Zustand + TanStack Query state separation](https://dev.to/androbro/simplifying-data-fetching-with-zustand-and-tanstack-query-one-line-to-rule-them-all-3k87)
- [TanStack Query vs. global state](https://tanstack.com/query/v4/docs/framework/react/guides/does-this-replace-client-state)
- [Mobile comparison UX: vertical scroll > side-by-side](https://ux.stackexchange.com/questions/86440/better-ux-when-comparing-large-copy-on-a-mobile-display)
- [Responsive stacking patterns](https://webquality.osu.edu/blog/accordions-vs-tabs)
- [TanStack Router best practices](https://lobehub.com/skills/aarsh21-better-issues-tanstack-router-best-practices)
