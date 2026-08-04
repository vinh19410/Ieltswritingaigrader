# Red-Team: Assumption Destroyer — Results Page v2 Plan

Target: `plans/260804-1034-results-page-v2-high-fidelity-dashboard-ui/` (plan.md + phase-01..05).
Posture: hostile. Every claim treated false until source proved it. All paths relative to worktree root
`/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-results-page-v2-high-fidelity-dashboard`.

Findings most-severe first.

---

## CRITICAL

### C1 — "Before→after old→new" is IMPOSSIBLE under the plan's "keep same props" rule
Claim: Phase 4 will render old→new overall + per-criterion up-arrows while keeping `GradingUpgradedScoreSummary` props unchanged.
- Evidence: `phase-04-improved-rewrite-section-redesign.md:33-34,47,67` ("muted old → large green new band ... four criteria old→new with green up-arrows" AND "keep the same props (`upgradedBands`, `upgradedOverallBand`, `wordCount`)"); `grading-upgraded-score-summary.tsx:20-28` (props are ONLY `upgradedBands`/`upgradedOverallBand`/`wordCount` — NO original bands); `grading-full-essay-rewrite-section.tsx:16-25` (section never receives original bands either); `GradingResults.tsx:135-142` (passes only `result.upgradedBands`/`upgradedOverallBand`, NOT `result.overallBand`/`result.taskResponse.band`…).
- Failure scenario: implementer builds the "old → new" comparison, discovers the "old" numbers do not exist in scope, then EITHER fabricates a placeholder "before" (fake data — violates dev rules) OR threads `result.overallBand` + four criterion bands as NEW props through `GradingFullEssayRewriteSection` → `GradingUpgradedScoreSummary`, directly breaking the phase's own risk mitigation ("restyle markup only, keep prop contract") and the plan-wide "no data-shape changes" claim. The acceptance criterion "before→after prominent (old→new)" cannot be met without a prop-contract change the plan forbids.
- Suggested plan fix: Explicitly authorize adding original-band inputs (`originalOverallBand`, `originalBands`) to `GradingFullEssayRewriteSection` + `GradingUpgradedScoreSummary`, thread them from `GradingResults` `result`, and delete the "keep same props" constraint for these two components. Redefine the Phase 4 risk note accordingly.

---

## HIGH

### H1 — Phantom "Export PDF actions slot" integration; there is nothing to preserve
Claim (repeated as load-bearing): "Export PDF button injected by submission-detail via `ResultShareTopBar` `actions` slot" is an existing integration to keep as "the single injection point."
- Evidence: `plan.md:59`; `phase-01-start.md:25,76`; `grading-results-feedback-sections.tsx:117-124` (`actions?` prop exists but comment only says "e.g. Export PDF"); `GradingResults.tsx:99` renders `<ResultShareTopBar submissionId={result.submissionId} />` with NO `actions`; `submission-detail-view.tsx` (entire 45-line file) has NO Export PDF and passes NO `actions`; grep of `apps/web/src` shows `actions=` is never passed to `ResultShareTopBar` and no `pdf`/`exportPdf` symbol exists.
- Failure scenario: plan's Phase 1 risk mitigation anchors the whole "no duplicate Share" decision on preserving a slot that is never wired. Implementer wastes effort "preserving" a non-feature, or worse assumes Export PDF exists and ships a header that references it. Success criterion "Export PDF preserved" is unfalsifiable — nothing to regress against.
- Suggested plan fix: Delete every "Export PDF actions slot" preservation claim, OR restate it as "the `actions` slot is currently unused; keep it available but do not claim an existing integration." Remove Export PDF from acceptance/Goal-4 preservation list.

### H2 — Duplicate Revise / New-essay buttons in page variant (only Share dedup is planned)
Claim: sticky header actions "mirror `ResultActionsSection`"; plan only guards against "duplicate share buttons."
- Evidence: `phase-01-start.md:37-40,54,76` (header gets Share/Revise/New essay; dedup language covers Share ONLY); `GradingResults.tsx:143-148` (`ResultActionsSection` still rendered); `grading-results-feedback-sections.tsx:144-177` (that section renders Share + Revise + New essay).
- Failure scenario: page contexts (`/results`, submission-detail, admin) show Revise + New-essay TWICE — once in sticky header, once at grid bottom. Passes typecheck/lint/build (acceptance gate is green) but is a visible UX regression. Plan's dedup note does not catch it.
- Suggested plan fix: State explicitly whether `ResultActionsSection` is removed in `variant==="page"` (and kept for `embedded`, which has no header) or whether the header omits Revise/New-essay. Pick one; do not defer.

### H3 — Shared route already has its own page header → double header
Claim: sticky summary header should render in all "page contexts" including shared.
- Evidence: `routes/shared.$shareToken.tsx:73-90` renders `<header>` with "Shared submission" / "WriteBuddy review" immediately above `<GradingResults ... readOnly>`; `plan.md:60` + success criteria treat shared as a page context that gets the sticky header.
- Failure scenario: shared readOnly page shows route `<header>` AND the new sticky band/title header stacked — two competing titles, wasted vertical space, and the sticky one overlaps the route header on scroll. No surface owner reconciled the two.
- Suggested plan fix: Decide per-surface: either suppress sticky header on shared (treat like embedded) or remove the route-level `<header>`. Add to Phase 1 the explicit list of which of the 5 surfaces actually mount the sticky header.

### H4 — One sticky `top-*` offset cannot be correct across ≥3 different layouts
Claim: "verify sticky offset against the app shell/nav ... use a token/const, not a magic number" — implicitly one value.
- Evidence: `phase-01-start.md:27-28,56,75`; `/results` is under `_app` layout (`routes/_app/results.tsx:7`); shared is a STANDALONE route with its own wrapper and no `_app` nav (`routes/shared.$shareToken.tsx:13` `createFileRoute("/shared/$shareToken")`); admin lives under a different `/admin` shell (`admin-submission-detail-view.tsx`).
- Failure scenario: a single offset tuned to `_app` nav height leaves a gap or overlaps content on the shared/admin layouts (different or absent top nav). "No nav overlap" acceptance passes on `/results` but silently fails on shared/admin.
- Suggested plan fix: Either make the sticky offset layout-derived (measure/consume the shell's nav-height token per layout) or restrict sticky behavior to `_app` surfaces and make it non-sticky elsewhere. Enumerate the offset per surface in Phase 1.

---

## MEDIUM

### M1 — `variant` only suppresses the sticky header, NOT internal grid density → cramped/overflow embedded
Claim: `variant="embedded"` cleanly handles Full Test embedding.
- Evidence: `full-test-results.tsx:131` (`2xl:grid-cols-2` — each `GradingResults` gets ~half viewport); `GradingResults.tsx:108` internal `grid gap-4 lg:grid-cols-2` fires at `lg` regardless of embed width; `phase-05-...:26` only "verify column spans." The new two-card hero (Phase 2) + prominent before/after (Phase 4) increase min-width inside that half-width panel.
- Failure scenario: at 2xl the embedded panel is ~half-width but still forces internal 2-column hero + wide before/after → content clips or triggers horizontal scroll, contradicting "mobile no horizontal scroll" AND the desktop-embedded case. `variant` does nothing about this because it is scoped to the header only.
- Suggested plan fix: Have `variant="embedded"` also gate internal responsive density (e.g. force single-column internals, or use container-query breakpoints instead of viewport `lg:`). Call this out in Phase 2/4/5, not just "verify."

### M2 — Forcing a "green new band" misrepresents lower upgraded bands
Claim: Phase 4 wants "large green new band."
- Evidence: `phase-04-...:33`; band-color system `grading-band-color.ts:10-16` maps <6 to orange/red, 6–7 to yellow. Upgraded overall band is arbitrary (e.g. 6.0–6.5).
- Failure scenario: a 6.0 upgraded band rendered in green implies band-8 quality, contradicting the app-wide color semantics and the plan's own "reuse helpers, no hardcoded hex." Misleads users.
- Suggested plan fix: Color the "new" band via `getBandColorClass(upgradedOverallBand)`; reserve green/arrows purely for the delta indicator, not the band chip.

### M3 — Folding `ResultShareTopBar` into the header may strip Share from embedded Full Test panels
Claim: "existing `ResultShareTopBar` either folds into the header or is kept — decide during implementation."
- Evidence: `phase-01-start.md:39-40`; `full-test-results.tsx:42-49` `ResultPanel` passes NO `readOnly` (so `readOnly=false`) and no explicit share suppression; `app-flow-store.ts:82-83` `toDisplayFullTestResult` spreads `...result`, so `submissionId` MAY survive onto embedded results; `GradingResults.tsx:98-100` currently renders `ResultShareTopBar` whenever `showShareActions && submissionId`.
- Failure scenario: if embedded task results carry `submissionId`, folding Share into the (suppressed-in-embedded) sticky header silently removes the Share button that Full Test panels render today. The plan defers this without checking whether embedded results are shareable.
- Suggested plan fix: Verify whether Full Test task results have `submissionId`. If yes, keep a non-header Share path for embedded; document the decision instead of deferring.

### M4 — Redesigned "readable essay panel" renders empty chrome when the rewrite is malformed
Claim: Phase 4 wraps `HighlightedRewrite` in a dedicated light panel; body always present.
- Evidence: `grading-highlighted-rewrite.tsx:14-15` returns `null` when `splitImprovedEssayParagraphs` fails; contract enforces exactly-4 non-empty paragraphs (`packages/contracts/src/improved-essay-paragraph-structure.ts:20`); `grading-full-essay-rewrite-section.tsx:124` uses raw `endpointData.fullEssayRewrite` WITHOUT re-validating the 4-paragraph split, and render gate `:132` is only `fullEssayRewrite &&`.
- Failure scenario: a live-fetch rewrite that isn't 4 clean paragraphs passes the truthy gate, `GradingUpgradedScoreSummary` renders, then `HighlightedRewrite` returns null → the new dedicated essay Card shows header/padding with no body. Cached replay is safe (guarded), live-fetch is not.
- Suggested plan fix: In Phase 4, forward the null: hide the essay panel wrapper when `HighlightedRewrite` would render nothing (lift the null check or check `splitImprovedEssayParagraphs` before wrapping).

---

## LOW

### L1 — "Reuse label helpers from feedback-sections" — helpers are module-private
- Evidence: `grading-results-feedback-sections.tsx:14,18` `getTaskLabel`/`formatEssayTypeLabel` are NOT exported. `phase-01-start.md:37,53` says "reuse ... extract if needed" — acknowledged, but plan.md:87-88 Validation Log lists "label helpers" as "confirmed," implying reuse-ready. Requires an export edit before reuse; note it so it isn't assumed free.

### L2 — Sticky header center title will surface hardcoded, non-localized strings
- Evidence: `submission-detail-view.tsx:32` title `"Saved submission"`, `admin-submission-detail-view.tsx:29` `"Saved submission"`, `shared.$shareToken.tsx:86` `"Shared submission"` — all hardcoded English, not i18n. Promoting `question.title` into a prominent sticky header makes these literals visually dominant. Plan claims "no i18n-key changes," but this exposes existing non-localized strings more prominently.

---

## Cross-cutting note
Phase 2 splits `OverallBandSection` into two sibling cards inside the single masonry `grid ... lg:grid-cols-2` (`GradingResults.tsx:108-149`, `ResultActionsSection` uses `lg:col-span-2` at `:143`/`feedback-sections.tsx:160`). Adding one grid child reflows every following card's column placement. Plan flags this only as "coordinate column spans" — treat as a real reflow risk across all 5 surfaces, not a styling afterthought.

## Unresolved Questions
1. Do Full Test task results carry `submissionId` (drives M3)? Not conclusively resolved from `app-flow-store.ts`.
2. Which of the 5 surfaces are intended to actually mount the sticky header (drives H3/H4)? Plan says "page contexts" but never enumerates.
3. Is "Export PDF" a future feature the plan pre-supposed, or a hallucination (drives H1)? No trace in code.

Status: DONE
