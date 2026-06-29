# Brainstorm Report — WriteBuddy Web Feature Ideas for Student Learning

**Date:** 2026-06-10  
**Scope:** `apps/web/` — new/improved features to help learners improve faster and raise their IELTS band score  

---

## Codebase Context

- **Stack:** Vite + React, TanStack Router/Query, Zustand, shadcn/ui, Recharts (`ui/chart.tsx` exists), i18n (vi/en)
- **Core flow:** Question selection → Essay submission → Grading result (polling) → Submission history
- **Already built:** Leaderboard (highest band, most improved, most active), Quota system, Onboarding, Subscription/plans, Auth
- **Grading result:** Displays band score per 4 criteria (TA, CC, LR, GRA) + strengths/weaknesses/suggestions at criterion level — no sentence/word-level annotation yet
- **`/tracking` route:** Currently only error tracking, no progress analytics
- **Submission detail:** Shows essay + grading result, no comparison or revision flow

---

## Feature Ideas

### Group 1 — Deeper Feedback (Highest Impact)

**A. Inline Annotation — Highlight errors directly in essay**  
Annotate exact sentences/words in the essay with explanations. E.g., "Moreover, it is clearly that..." → underline "it is clearly" → tooltip "Grammar: use 'clear' (adjective) after 'is'".  
→ Learner knows exactly what to fix, not just general criteria comments.

**B. Smart Revision — Resubmit revised essay & compare before/after**  
After receiving feedback, user revises and resubmits. App shows delta scores (e.g., CC: 5.5 → 6.5 ↑) and highlights improved sections.  
→ Concrete learning loop instead of reading feedback and ignoring it.

---

### Group 2 — Personal Progress & Analytics

**C. Criterion Trend Chart**  
Line charts per criterion (TA, CC, LR, GRA) across submissions over time. `/tracking` route is the natural home.  
*Recharts already available via `ui/chart.tsx`.*  
→ Learner sees which criterion is trending up/down.

**D. Weak Area Profile**  
Aggregate across all submissions: lowest criterion, most recurring error types (grammar, vocabulary, coherence). Display as radar chart or heatmap.  
→ Learner knows what to prioritize instead of practicing randomly.

---

### Group 3 — Targeted Practice

**E. Timed Writing Mode**  
Task 1: 20 min timer, Task 2: 40 min timer. Auto-submit or warn on timeout. Word count target indicator (≥150 / ≥250 words).  
→ Simulates real exam conditions; trains time management.

**F. Model Answer Comparison**  
After receiving result, show a band 7–8 model answer for the same question. Highlight structure, vocabulary, cohesive devices.  
→ More concrete than reading theory.

**G. Vocabulary Builder**  
When AI suggests vocab upgrades (e.g., "use 'constitute' instead of 'make up'"), auto-save to "My Vocab List". User can review and mark as learned.  
→ Builds Lexical Resource incrementally over practice sessions.

---

### Group 4 — Gamification & Engagement

**H. Writing Streak + Daily Challenge**  
Streak counter for each day with at least 1 submission. Daily challenge question with daily-specific leaderboard.  
→ Suits Vietnam learner psychology (gamification affinity), improves retention.

**I. Band Target & Study Plan**  
User sets a goal (e.g., "Reach band 7 in 3 months"). App calculates submissions/week needed based on current band, recommends question types to focus on.  
→ Personalization, gives learner a clear roadmap.

---

### Group 5 — Quick Wins (Easy to build, immediate impact)

**J. "Common Mistakes" Summary**  
In submission history, add a section summarizing top 3–5 recurring errors across all submissions. Short and actionable.

**K. Word Count & Complexity Stats**  
In submission detail, add: word count, avg sentence length, vocabulary diversity ratio (unique/total words). These map directly to LR and GRA band descriptors.

---

## Recommended Top 3 (Prioritized)

| Priority | Feature | Rationale |
|----------|---------|-----------|
| 1 | **A — Inline Annotation** | Most specific feedback → learner knows exactly what to fix |
| 2 | **C — Criterion Trend Chart** | Recharts already in codebase, data exists in submission history; low build cost |
| 3 | **E — Timed Writing Mode** | Simple to build, simulates real exam conditions |

---

## Open Questions

- Does the grading API return sentence-level error data, or would inline annotation require a new API contract?
- Is the submission history data sufficient for trend charts (enough submissions per user in practice)?
- Should timed mode be gated behind subscription or available on free tier for acquisition?
