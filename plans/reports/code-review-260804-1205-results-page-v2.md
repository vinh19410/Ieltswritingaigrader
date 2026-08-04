
---

## Orchestrator resolution (post-review)

- **I1 (Important) — FIXED:** hero `OverallBandSection` (lg:col-span-2) moved BEFORE `QuestionSummarySection` in `GradingResults.tsx` grid, matching Stitch v2 (hero leads, full-width) and eliminating the empty lg cell. Comment added.
- **M1 (Minor) — FIXED:** per-criterion arrow in `grading-upgraded-score-summary.tsx` now shows `ArrowUp` only when `band > original`, else neutral `ArrowRight` (no misleading "increase" when band unchanged/lower). Overall band already used neutral ArrowRight.
- **M2/M3/M4 — accepted as-is:** M2 no-op (block:"center"); M3 title dual-render is intentional (sticky summary vs collapsible prompt card); M4 low-contrast is a pre-existing band-chip pattern, numeric value present elsewhere.
- Re-verified after fixes: `pnpm --filter web typecheck` PASS, production compile PASS (`✓ built`), unit tests 118/118 PASS.
