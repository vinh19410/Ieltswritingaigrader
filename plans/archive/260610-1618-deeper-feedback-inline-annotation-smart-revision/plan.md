---
title: "Deeper Feedback: Inline Annotation + Smart Revision Flow"
description: "Add inline essay error annotation with hover tooltips and a revise-and-compare flow showing band score deltas"
status: complete
priority: P1
branch: "develop"
tags: ["feature", "ux", "feedback"]
blockedBy: []
blocks: []
created: "2026-06-10T09:19:11.781Z"
createdBy: "ck:plan"
source: skill
---

# Deeper Feedback: Inline Annotation + Smart Revision Flow

## Overview

Two features that close the "read feedback → ignore it" loop for IELTS learners:

**A. Inline Annotation** — highlight erroneous words/phrases directly in the essay text with tap/hover Popovers showing correction + explanation. Learner sees exactly what to fix, not just general category comments.

**B. Smart Revision Flow** — "Revise Essay" button pre-fills the textarea with the original essay, stores the old result, and after resubmission shows a delta comparison card (↑/↓/= per criterion).

Both share one prerequisite: keeping essay content + previous-result state available in the Zustand flow store.

## Phases

| Phase | Name | Status | Effort |
|-------|------|--------|--------|
| 1 | [Extend Flow Store](./phase-01-extend-flow-store.md) | Complete | 1h |
| 2 | [Inline Annotation Component](./phase-02-inline-annotation-component.md) | Complete | 2h |
| 3 | [Integrate Annotations into Results](./phase-03-integrate-annotations-into-results.md) | Complete | 1h |
| 4 | [Smart Revision Navigation](./phase-04-smart-revision-navigation.md) | Complete | 2h |
| 5 | [Score Delta Comparison UI](./phase-05-score-delta-comparison-ui.md) | Complete | 1.5h |

## Key Files

| File | Role |
|------|------|
| `apps/web/src/app/app-flow-store.ts` | Add `revisionEssayContent`, `revisionEssaySections`, `previousGradingResult` |
| `apps/web/src/app/components/GradingResults.tsx` | Mount annotation view + delta card + Revise button |
| `apps/web/src/app/components/essay-annotation-view.tsx` | **New** — annotated essay renderer |
| `apps/web/src/app/components/score-delta-card.tsx` | **New** — before/after comparison card |
| `apps/web/src/routes/_app/results.tsx` | Read store fields, wire Revise button |
| `apps/web/src/routes/_fullscreen/submit.$questionId.tsx` | Add `validateSearch` for `?revise=true`, pass `isRevision` to mutation |
| `apps/web/src/app/components/EssaySubmission.tsx` | Accept `initialSections?: EssaySection[]`, store content before submit |

## Architecture

```
app-flow-store (Zustand)
  ├─ gradingResult              ← current result (essay stripped)
  ├─ previousGradingResult      ← NEW: result before revision (null unless isRevision=true)
  ├─ revisionEssayContent       ← NEW: flat joined string for annotation rendering
  └─ revisionEssaySections      ← NEW: EssaySection[] for structured form pre-fill

EssaySubmission (component)
  └─► handleSubmit: setRevisionContent(fullContent, sections) BEFORE onSubmit
       └─► captures content for BOTH sync + async grading paths before unmount

submit.$questionId.tsx (route, _fullscreen layout)
  ├─► validateSearch: { revise: boolean }
  ├─► useGradingMutation(isRevision)
  │     └─► onSuccess: setGradingResult(result, isRevision)
  └─► QuestionSubmitView: passes initialSections from store when revise=true

results.tsx (route, _app layout)
  ├─► GradingResults (receives essayContent + previousResult from store)
  │     ├─► EssayAnnotationView  — highlights errors inline with Popover
  │     ├─► ScoreDeltaCard       — before/after bands (only when previousResult exists)
  │     └─► "Revise Essay" → navigate /_fullscreen/submit/$questionId?revise=true
  └─► PollingView: reads isRevision from sessionStorage, passes to setGradingResult
```

## Dependencies

None.

## Red Team Review

### Session — 2026-06-10
**Findings:** 10 (10 accepted, 0 rejected)
**Severity breakdown:** 3 Critical, 5 High, 2 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---------|----------|-------------|------------|
| C1 | Wrong submit route path (`_app/submit.tsx` doesn't exist) | Critical | Accept | Phase 4, plan.md |
| C2 | `initialContent` incompatible — form uses `EssaySection[]`, not a textarea | Critical | Accept | Phase 1, Phase 4 |
| C3 | Essay content never captured — `pendingEssayRef` nulled before `onSuccess` | Critical | Accept | Phase 1 |
| H1 | Polling path never stores `revisionEssayContent` — async jobs silently broken | High | Accept | Phase 1, Phase 4 |
| H2 | `previousGradingResult` promotes on every grading — stale delta on unrelated essays | High | Accept | Phase 1 |
| H3 | New i18n keys added to wrong namespace (`submission.json` instead of `common.json`) | High | Accept | Phase 3, Phase 4, Phase 5 |
| H4 | `ScoreDeltaCard` calls `t()` without `useTranslation` hook — runtime crash | High | Accept | Phase 5 |
| H5 | `indexOf` first-occurrence-only — repeated error phrases skip second occurrence | High | Accept | Phase 2 |
| M1 | `setGradingResult` call site audit missing (`.data` vs `.result` shape variants) | Medium | Accept | Phase 1 |
| M2 | Optional `essayContent` prop silently broken — no type error when Phase 1 incomplete | Medium | Accept | Phase 3 |

### Whole-Plan Consistency Sweep
All 10 findings applied. Key changes across files:
- Phase 1: Store now has 3 new fields (`revisionEssayContent`, `revisionEssaySections`, `previousGradingResult`); content captured in `EssaySubmission.handleSubmit` before `onSubmit`; `setGradingResult` takes `isRevision` flag; `setSelectedQuestion` clears revision fields.
- Phase 2: Annotation algorithm normalized (collapse `\n\n`, no Map dedup, left-to-right greedy scan).
- Phase 3: `essayContent` prop is non-optional string (not `essayContent?`); i18n key goes to `common.json`.
- Phase 4: Targets `/_fullscreen/submit.$questionId.tsx` (not phantom `_app/submit.tsx`); pre-fills `initialSections?: EssaySection[]`; `isRevision` passed via mutation + sessionStorage for polling path.
- Phase 5: `useTranslation('common')` added to `ScoreDeltaCard`; i18n key goes to `common.json`.
- plan.md Architecture diagram updated to reflect correct route paths and 3 new store fields.

No unresolved contradictions remain.

## Validation Log

### Session 1 — 2026-06-10
**Trigger:** `--deep` mode post-red-team validation interview
**Questions asked:** 5

#### Questions & Answers

1. **[Architecture]** EssaySubmission.tsx store coupling — direct `setRevisionContent` call inside `handleSubmit` vs hoisting via `onBeforeSubmit` callback prop.
   - Options: Couple to store in EssaySubmission | Hoist via onBeforeSubmit callback
   - **Answer:** Couple to store in EssaySubmission
   - **Rationale:** Pragmatic choice — `handleSubmit` is the only location with assembled `fullContent` + `sections`. Hoisting adds prop surface for a single call site.

2. **[Assumptions]** Annotation view renders flat paragraph (paragraph breaks normalized away) instead of original 4-section structure.
   - Options: Flat paragraph is fine | Preserve paragraph breaks
   - **Answer:** Flat paragraph is fine
   - **Rationale:** Read-only feedback context — learners care about highlighted errors, not formatting.

3. **[Scope]** Revise Essay button for custom submissions (no `selectedQuestion`).
   - Options: Hide silently | Show disabled with tooltip | Support custom revision
   - **Answer:** Hide button silently
   - **Rationale:** No `questionId` to navigate to; silent omission is consistent with the no-question context.

4. **[Risks]** sessionStorage `gradingIsRevision` key collision across simultaneous tabs.
   - Options: Accept the risk | Scope key to jobId
   - **Answer:** Accept the risk
   - **Rationale:** Multi-tab simultaneous revision is negligible for an IELTS grader; key is removed immediately after read.

5. **[Architecture]** ScoreDeltaCard criterion labels — i18n keys vs hardcoded English.
   - Options: Add i18n keys for both locales | Hardcode English labels
   - **Answer:** Add i18n keys for both locales
   - **Rationale:** App supports EN/VI; criterion labels should be translatable. **→ Phase 5 updated.**

#### Confirmed Decisions
- Store coupling in EssaySubmission: confirmed as planned
- Flat annotation layout: confirmed as planned
- Custom submission button: hidden silently, confirmed as planned
- sessionStorage risk: accepted, confirmed as planned
- Criterion labels i18n: **NEW** — add `grading.criteria.*` keys to `common.json`

#### Action Items
- [x] Phase 5: Add i18n keys for criterion labels (`grading.criteria.overall/taskResponse/coherence/lexical/grammar`) and update ScoreDeltaCard to use them

#### Impact on Phases
- Phase 5: Criterion labels must use `t('grading.criteria.*')` keys — hardcoded English strings replaced.

### Verification Results
- **Tier:** Full (5 phases)
- **Claims checked:** 8
- **Verified:** 8 | **Failed:** 0 | **Unverified:** 0
- Red Team section present → full tier check skipped per guard; targeted spot-checks run instead.

#### Spot-checks
1. [Fact Checker] `EssaySection` export — VERIFIED (`structured-essay-form.tsx:11`)
2. [Contract Verifier] `setGradingResult` call sites — VERIFIED 2 exact matches (`submit.$questionId.tsx:67`, `results.tsx:63`)
3. [Fact Checker] `apps/web/src/app/components/ui/popover.tsx` — VERIFIED
4. [Fact Checker] `apps/web/src/app/components/ui/collapsible.tsx` — VERIFIED
5. [Fact Checker] `overallBand`, `taskResponse`, `coherenceCohesion`, `lexicalResource`, `grammaticalRange` fields — VERIFIED (`grading-contracts.ts:55-59`)
6. [Fact Checker] `GradingResults.tsx` uses `useTranslation('common')` — VERIFIED (`:52`)
7. [Fact Checker] `validateSearch` not yet in route (expected — not yet implemented) — OK
8. [Contract Verifier] `EssaySection` imported from `structured-essay-form.tsx` path in `EssaySubmission.tsx` — VERIFIED (`:17`)

### Whole-Plan Consistency Sweep
- Files reread: plan.md, phase-01 through phase-05
- Decision deltas from validation: 1 (Phase 5 criterion labels → i18n keys)
- Reconciled stale references: 1 (phase-05 ScoreDeltaCard hardcoded labels replaced with i18n keys)
- Unresolved contradictions: 0
