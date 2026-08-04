# Red-Team: Results Page v2 — Failure Mode Analyst

Plan: `plans/260804-1034-results-page-v2-high-fidelity-dashboard-ui/` (plan.md + phase-01..05)
Posture: hostile regression hunt. All findings cite worktree source. Read-only. No builds.

---

## CRITICAL

### C1 — Plan preserves a "Export PDF actions slot" that does not exist (phantom integration)
Phase 1 makes "preserve `ResultShareTopBar` `actions` slot integration (Export PDF injected by submission-detail)" a hard requirement and a consolidation constraint.
Evidence it is fictional:
- `grading-results-feedback-sections.tsx:122` — `actions?` is documented only as *"e.g. Export PDF"* (aspirational comment).
- `GradingResults.tsx:99` — the ONLY caller renders `<ResultShareTopBar submissionId={...} />` with **no `actions`**.
- `submission-detail-view.tsx:26-37` — renders `<GradingResults>` only; **no `ResultShareTopBar`, no Export PDF button, no `actions` injection**.
- grep across `apps/web/src`: no PDF-export UI anywhere; `user-settings-form.tsx:46` shows PDF is a server-side *email* feature.
- `plans/reports/advise-260726-2140-remove-grading-pdf-keep-auto-email.md` — client grading PDF was **deliberately removed**.
Referenced in plan: `phase-01-start.md:24,76`, `plan.md:58`, Goal 4 `plan.md:39`.
Failure scenario: implementer either (a) burns effort "consolidating a single injection point" that has zero live callers, (b) re-invents an Export PDF button believing it exists → scope creep the user already rejected, or (c) deletes `ResultShareTopBar` assuming Export lives elsewhere and loses the results title/Share row. The plan's Validation Log claims "30/30 verified" (`plan.md:84-90`) — this claim is **false**; the actions-slot integration was never verified against source.
Plan fix: strike all "Export PDF actions slot" language from Phase 1; state the real contract — `ResultShareTopBar` renders only the results title + Share dialog, gated by `shouldShowResultShareActions` + `result.submissionId` (`GradingResults.tsx:91-100`). Decide only: fold that title/Share row into the sticky header vs keep it. No Export.

### C2 — "Before→After" rewrite is impossible under the "keep the same props / no data-shape changes" constraint
Phase 4 success criterion: "old→new overall + per-criterion up-arrows" (`phase-04:14,31-33,47,54,61`). But the component only receives the **new** bands:
- `grading-upgraded-score-summary.tsx:20-28` — props are `upgradedBands`, `upgradedOverallBand`, `wordCount` only. **No original bands.**
- `grading-full-essay-rewrite-section.tsx:16-25` — section itself never receives original bands.
- `GradingResults.tsx:135-142` — passes only upgraded* + rewrite/collocations; the original `result.overallBand` / `result.taskResponse.band` etc. are **not** threaded down.
Phase 4 simultaneously mandates "keep the same props" (`phase-04:34,67`) and plan mandates "no data-shape changes" (`plan.md:25`).
Failure scenario: you cannot render a "before" column / up-arrow delta without the original bands. Implementer must thread new props `GradingResults → GradingFullEssayRewriteSection → GradingUpgradedScoreSummary` (original overall + 4 criteria) — a real data-flow change that Phase 4's own risk note forbids ("could break replay → restyle markup only, keep prop contract"). Either the arrows silently ship without a real "before" (fake/hardcoded baseline = violates dev-rules "no fake data"), or the prop contract changes and replay (saved/shared) paths must be re-verified.
Plan fix: explicitly authorize adding read-only original-band props threaded from `result` in `GradingResults`; add replay + shared + admin(stripped) re-verification to Phase 4 Todo. Or downgrade the "before→after arrows" to "after-only" and update the success criteria.

---

## HIGH

### H1 — "Zones 2–4 restyle independently" is false: one shared auto-flow grid couples every zone
`plan.md:52` asserts phases 2→1, 3→1, 4→1 restyle "zones independently". Reality: `GradingResults.tsx:108-149` is a **single** `grid gap-4 lg:grid-cols-2` with ALL sections as sibling grid items in source order (Question, Overall, Strengths, AnnotatedEssay, CriteriaTabs, ParagraphFeedback, Rewrite, Actions). Only two children opt into full width: rewrite `lg:col-span-2` (`grading-full-essay-rewrite-section.tsx:101`) and actions `lg:col-span-2` (`grading-results-feedback-sections.tsx:160`). Everything else is masonry auto-flow.
Failure scenario: Phase 2 splitting `OverallBandSection` into two cards or making the hero full-width **adds/removes a grid child** and shifts the column parity of every downstream card Phase 3 owns — and the pairing already differs per surface because Question/Strengths/AnnotatedEssay/Actions are all conditional (`GradingResults.tsx:109,112,116,143`; shared has no strengths & `submissionId:undefined`; admin strips rewrite + `readOnly`). So "independent" hero and body restyles will silently reflow each other, differently on `/results` vs shared vs admin vs Full Test.
Plan fix: Phase 1 must own the *grid contract* explicitly (which sections are full-width rows vs 2-col), and Phases 2–4 must declare their `col-span` up front. Add a cross-surface reflow check (present/absent optional cards) to Phase 5.

### H2 — New sticky header collides with the app's own `sticky top-0 z-20` header on mobile
`app-shell.tsx:45` — mobile app header is `sticky top-0 z-20 ... md:hidden`. Its scroll container is `SidebarInset` (`app-shell.tsx:44`, `overflow-x-hidden` forces `overflow-y:auto` → this is the sticky scroll context, confirmed because the app header already sticks inside it). The new results sticky header (`phase-01:27` `position:sticky; top-*`) lives deeper in the SAME scroll container, so at `top-0` it stacks onto the app header at the same offset with a z-index fight.
Desktop is fine: the desktop header is `md:block` and **not** sticky (`app-shell.tsx:54`).
Failure scenario: on mobile the v2 summary header overlaps the "WriteBuddy / Essay workspace" bar or covers content. Phase 1 says "use a token/const, not a magic number" (`phase-01:75`) — but **no shared header-height token exists**; the mobile header height is content-derived (`px-4 py-3` + two text lines). Implementer will hardcode a guess.
Plan fix: specify results-header offset = mobile app-header height and z-index < 20; or make the results header non-sticky under `md` (Phase 5 already hints at this — promote it into Phase 1 as the decision, not a maybe).

---

## MEDIUM

### M1 — `scroll-mt-24` is now shared by two stacked sticky layers
`essay-annotation-view.tsx:211` — annotation spans use `scroll-mt-24` (6rem), tuned for the old layout. `scrollToAnnotation` uses `block:"center"` (`GradingResults.tsx:81`) which mitigates most cases, but for annotations near document top (short essays) or if the new sticky header is tall, the flashed span can land under the sticky header. Phase 3 calls annotation styling "visual-only" (`phase-03:40,64`) and never revisits the scroll offset.
Failure scenario: click an error → tab switches, essay scrolls, but the 1.8s ring flash (`GradingResults.tsx:70`) is partly hidden behind the sticky header on `/results` / submission detail.
Plan fix: add a Phase 3 step to re-tune `scroll-mt-*` to (sticky header height + gap), or keep the header out of the scroll path.

### M2 — Error→tab switch is a cross-file magic-string contract, not "props"
The tab switch depends on exact string equality across three files: values `"taskResponse" | "coherence" | "lexical" | "grammar"` in `grading-criterion-tab-values.ts:3`, consumed by `getGradingAnnotationSelectionState` (`grading-annotation-selection.ts:19`), stored as `activeCriterionTab` (`GradingResults.tsx:55`), and matched by `Tabs value=` / `TabsTrigger value=` / `TabsContent value=` (`grading-results-score-sections.tsx:265-315`). The active flash also depends on `CRITERION_STYLES[criterion].activeHighlightClass` (`grading-inline-error-criterion-styles.ts:28,39,50,61,72`).
Phase 3 restyles `CriteriaTabsSection` and lists `grading-inline-error-criterion-styles.ts` as "reference/visual-only" (`phase-03:40`). These strings/classes are NOT "props"; a well-intentioned rename (`"coherence"`→`"coherenceCohesion"`) or a color-token rewrite that drops the `ring-2 ... activeHighlightClass` silently breaks the tab switch or the flash — passes typecheck, dies in prod.
Plan fix: Phase 3 must explicitly freeze the tab `value` strings and the `activeHighlightClass`/`tabTriggerClass` keys; restyle only visual utility classes, never the `data-[state=active]` selectors or value strings.

### M3 — `variant="embedded"` suppresses only the sticky header, not the viewport-driven inner 2-col grid
`full-test-results.tsx:131` embeds two `GradingResults` in `2xl:grid-cols-2` (each ~half of `max-w-7xl`). But each `GradingResults` keeps `max-w-7xl mx-auto` (`GradingResults.tsx:97`) and an inner `lg:grid-cols-2` (`:108`) keyed to **viewport**, not container. At ≥lg viewport a half-width embedded panel still splits into two ~300px columns → cramped; the v2 hero two-card split (Phase 2) makes it worse. `ResultPanel` (`full-test-results.tsx:31-50`) currently passes no `variant`.
Phase 5 verification is keyed to viewport breakpoints (`phase-05:24-26`) and won't fix container-width density; Phase 1 `variant` only gates the header (`phase-01:32-33`).
Plan fix: have `variant="embedded"` also force the inner grid to single-column (and drop `max-w-7xl`/`mx-auto`), or use container queries. Add an explicit embedded-panel density check to Phase 5.

### M4 — Sticky header must replicate `ResultActionsSection`'s readOnly + undefined-handler behavior exactly
`ResultActionsSection` returns `null` when `readOnly` (`grading-results-feedback-sections.tsx:157`) and conditionally renders Share/Revise/New only when handlers/`submissionId` exist (`:161-175`). Shared route passes `readOnly` + `submissionId:undefined` + no handlers (`shared.$shareToken.tsx:81-90`); admin passes `readOnly` (`admin-submission-detail-view.tsx:33`). If Phase 1 lifts Revise/New/Share into the sticky header (`phase-01:38`), it must reproduce: no actions on `readOnly`, no button when its handler is undefined, Share gated by `shouldShowResultShareActions` (`GradingResults.tsx:91-94`).
Failure scenario: sticky header renders a dead "Revise"/"New essay" on shared/admin, or a Share button on the `submissionId:undefined` shared view.
Plan fix: Phase 1 Todo should state the header reuses the exact gating predicates and null-on-readOnly, verified on shared + admin.

---

## Corroboration
- `plans/reports/advise-260726-2140-remove-grading-pdf-keep-auto-email.md` confirms client PDF export was intentionally removed — reinforces C1: the "Export PDF" the plan wants to preserve is gone by design.

## Unresolved Questions
1. Is the "Export PDF" in Goal 4 / Phase 1 a stale copy from a pre-removal design, or does the user actually want to (re)introduce a client Export PDF in this UI plan? (Blocks C1 resolution.)
2. For C2: is threading original bands into the rewrite section acceptable, or should the before→after be dropped to after-only? (User/data-shape decision.)
3. Should the results sticky header be non-sticky under `md` (avoiding H2 entirely), or offset below the mobile app header?

Status: DONE
