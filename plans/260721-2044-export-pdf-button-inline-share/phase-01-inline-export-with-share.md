# Phase 01: Inline Export PDF with Share

## Context

- Plan: [plan.md](./plan.md)
- User: nút xuất PDF nằm ngang với Share, không nằm dưới.

## Requirements

1. `ResultShareTopBar` nhận optional `actions` (ReactNode) render **trước** Share trong group nút.
2. `GradingResults`: khi có share → truyền Export vào `actions`; khi **không** share nhưng `showExport` → giữ row Export riêng (justify-end).
3. Nút Export trong top bar: `w-full sm:w-auto` để match Share trên mobile.
4. Không đổi logic `shouldShowExportPdfAction` / `shouldShowResultShareActions`.

## Files

| Action | Path |
|--------|------|
| Modify | `apps/web/src/app/components/grading-results-feedback-sections.tsx` |
| Modify | `apps/web/src/app/components/GradingResults.tsx` |

## Steps

1. Extend `ResultShareTopBar` props: `actions?: ReactNode`.
2. Wrap `actions` + `ShareSubmissionDialog` trong `div` flex wrap, gap-2, full-width mobile / auto desktop.
3. In `GradingResults`:
   - If share: render top bar with Export as `actions` when `showExport`.
   - Else if `showExport`: current standalone export row.
4. Smoke: typecheck web; run export visibility unit test (unchanged).

## Validation

- Manual mental model:
  - share+export → 1 top bar, 2 buttons
  - export only → 1 button right
  - share only → title + share
  - full test → unchanged
- `pnpm --filter @writebuddy/web exec tsc --noEmit` (or project typecheck)
- `pnpm --filter @writebuddy/web test -- grading-result-pdf-export-visibility` (or equivalent)

## Risks / rollback

- Risk: Share `w-full` + Export `w-full` stack tall on mobile — acceptable, matches existing Share full-width pattern.
- Rollback: revert 2 files.
