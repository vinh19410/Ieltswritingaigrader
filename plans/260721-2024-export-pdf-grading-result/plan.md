---
title: "Export PDF grading result"
description: "Client-side Export PDF for owner grading results (single + Full Test combined)."
status: pending
priority: P1
effort: "1d"
tags: [web, grading, pdf, export, tdd]
created: 2026-07-21
source_issue: "https://github.com/vinh19410/Ieltswritingaigrader/issues/56"
branch: "feat/export-pdf-grading-result"
ship_mode: beta
route: feature
---

# Export PDF grading result

## Overview

Owner đã login, đang xem grading result (single hoặc Full Test), bấm **Export PDF** → tải PDF offline WriteBuddy (scores + feedback cốt lõi + essay). Guest / shared `readOnly` **không** thấy nút. Full Test **bắt buộc 1 PDF gộp** Overall (Task2 double-weighted).

Source of truth: GitHub #56 (accepted brainstorm). Report: `plans/reports/brainstorm-260721-2020-export-pdf-grading-result.md`.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Pure export document builder (single + full-test merge) + unit tests | P1 |
| 2 | Client-side PDF download via dynamic-imported `jspdf` + Unicode font | P1 |
| 3 | Owner-only Export CTA on single result + Full Test results | P1 |
| 4 | i18n EN/VI for button + success/error toasts | P1 |

## Constraints / Decisions

| Topic | Decision |
|-------|----------|
| Scope content | Report gọn: header, overall, 4 criteria, strengthsSummary?, prompt+essay, top errors (capped), rewrite nếu có |
| Who exports | Signed-in owner view only: `!readOnly` and signed-in context. **Không** require `submissionId` (just-graded session OK). **Không** on shared page |
| Full Test | One combined PDF with Overall + Task1 + Task2 sections |
| Stack | Client-side only; **no** server `GET .../export.pdf` in v1 |
| Lib | `jspdf` (+ dynamic import on click). Unicode via Noto Sans TTF in `public/fonts` |
| Optional fields | Missing rewrite/vocab/strengthsSummary → skip section, no crash |
| Partial Full Test | Missing/no-response task → section "unavailable"/no-response note; disable export only when zero graded content |

## Non-goals (v1)

- Pixel-perfect UI clone / DOCX dump / batch history / email PDF / watermark
- Server-side PDF generation
- Export on guest or shared read-only page
- Chart image for Task 1

## Architecture

```text
UI (Export button)
  → visibility gate (readOnly / signed-in / has content)
  → build pure PdfExportDocument (single | full-test)
  → dynamic import jspdf + load Noto font
  → render lines + saveAs download
```

### Visibility (owner gate)

```ts
shouldShowExportPdfAction({
  readOnly?: boolean;
  isSignedIn?: boolean;
  hasExportableContent: boolean;
}): boolean
// true iff !readOnly && isSignedIn !== false && hasExportableContent
```

- Shared page passes `readOnly` → hidden.
- `_app` / full-test routes already require Clerk signed-in; button still checks `isSignedIn` when available.
- Unlike Share, **no** `submissionId` requirement (session just-graded still exportable).

### Document model (pure, testable)

- `buildSingleGradingPdfDocument(input)` → `PdfExportDocument`
- `buildFullTestGradingPdfDocument(input)` → `PdfExportDocument` with `mode: "full-test"` and overall from `fullTestOverallBand`
- Cap top errors (e.g. 12 examples across categories) for short study report

### PDF render

- `renderAndDownloadGradingPdf(doc, labels)` dynamic-imports `jspdf`, registers font, writes sections, `doc.save(filename)`
- Filename: `writebuddy-grading-{mode}-{YYYYMMDD-HHmm}.pdf`

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Pure model + visibility (TDD)](./phase-01-start.md) | Pending |
| 2 | [Phase 2: PDF renderer dynamic import](./phase-02-pdf-renderer-dynamic-import.md) | Pending |
| 3 | [Phase 3: UI export buttons and i18n](./phase-03-ui-export-buttons-and-i18n.md) | Pending |
| 4 | [Phase 4: Full Test combined export](./phase-04-full-test-combined-export.md) | Pending |

## Related files

### Create

- `apps/web/src/app/components/grading-result-pdf-export-model.ts`
- `apps/web/src/app/components/grading-result-pdf-export-visibility.ts`
- `apps/web/src/app/components/grading-result-pdf-export.ts`
- `apps/web/src/app/components/grading-result-export-button.tsx`
- `apps/web/src/app/components/grading-result-pdf-export-model.test.ts`
- `apps/web/test/grading-result-pdf-export-visibility.test.ts`
- `apps/web/public/fonts/NotoSans-Regular.ttf` (OFL; supports Vietnamese)

### Modify

- `apps/web/package.json` — add `jspdf` dependency
- `apps/web/src/app/components/GradingResults.tsx` — mount export button for owner
- `apps/web/src/app/components/grading-results-feedback-sections.tsx` — optional placement in actions / top bar
- `apps/web/src/app/components/full-test-results.tsx` — combined Full Test export CTA
- `apps/web/src/i18n/locales/en/common.json`
- `apps/web/src/i18n/locales/vi/common.json`
- `apps/web/package.json` test glob if new test path needs inclusion (prefer co-located `*.test.ts` already covered)

## Acceptance Criteria

- [ ] Export PDF button only when owner view: signed-in + not `readOnly` + has exportable graded content
- [ ] Single-task: downloads study-report PDF (header, overall, 4 criteria, optional strengths, prompt+essay, top errors, rewrite if present)
- [ ] Full Test: one combined PDF with Overall (T2-weighted) + Task1 + Task2 sections
- [ ] Missing optional fields do not crash; partial export OK
- [ ] No button on shared read-only / guest contexts
- [ ] Unit tests for pure builders (single + full-test) and visibility gate
- [ ] i18n EN/VI for button + toast success/error
- [ ] PDF lib loaded via dynamic import (not in initial bundle path of main UI graph)

## Test plan (TDD)

1. Write failing tests: visibility matrix; single builder sections; full-test overall merge + partial task.
2. Implement pure modules until green.
3. Manual/smoke: dynamic import path does not throw on empty optional fields (unit-level render with stubbed jspdf if needed; prefer pure model coverage as AC).
4. `pnpm --filter @writebuddy/web test` + `typecheck`.

## Risks

| Risk | Mitigation |
|------|------------|
| Vietnamese glyphs missing | Embed Noto Sans; include VI strings in sample test content for model (font smoke manual) |
| Bundle bloat | Dynamic import jspdf only on click |
| Full Test partial | Unavailable section; disable only if no graded content |
| Rewrite not loaded | Skip improved essay section |
| Ownership ambiguity without submissionId | Gate on `!readOnly` + signed-in + current session result (not share token view) |

## Open questions

- None — locked by issue #56.

## Validation Log

### Verification Results
- Claims checked: 12
- Verified: 11 | Failed: 0 | Unverified: 1
- Tier: Standard
- Findings:
  - `GradingResults` + `readOnly` shared route: VERIFIED (`shared.$shareToken.tsx`, `GradingResults.tsx`)
  - `fullTestOverallBand` exists: VERIFIED
  - `isNoResponseResult` / `getFullTestTaskBand`: VERIFIED
  - `ResultActionsSection` / share visibility patterns: VERIFIED
  - i18n `grading.*` EN/VI: VERIFIED
  - sonner toast pattern: VERIFIED
  - Web test script includes `src/app/components/*.test.ts`: VERIFIED
  - `jspdf` not yet installed: expected pre-implement
  - Noto font file not yet present: expected pre-implement
  - Strengths union string|object: VERIFIED in contracts
  - `isSignedIn` on export button: UNVERIFIED necessity (routes already gate) — keep as defense-in-depth

### Decisions (issue #56 locked; no interview blockers)
1. Content = compact report — confirmed
2. Owner-only, no submissionId required — confirmed
3. Full Test combined PDF mandatory — confirmed
4. Client jspdf + Noto local font — confirmed

### Whole-Plan Consistency Sweep
- No contradictory terms across plan + phases
- Unresolved contradictions: 0

## Red Team Review

| ID | Severity | Finding | Disposition | Rationale |
|----|----------|---------|-------------|-----------|
| RT1 | High | Strengths/suggestions may be objects (`problem`/`fix`) — naive string join breaks | Accept | Model must normalize via helpers |
| RT2 | Medium | Full Test with only no-response tasks could export empty noise | Accept | `hasExportableContent` requires ≥1 non-no-response graded result OR computable overall with real bands |
| RT3 | Medium | Font fetch offline failure | Accept | Catch + toast error; document dependency on `/fonts/NotoSans-Regular.ttf` |
| RT4 | Low | Dynamic import still needs type dependency | Accept | Install `jspdf` types if shipped |
| RT5 | Low | isSignedIn redundant on `_app` | Reject | Defense-in-depth; shared page still uses readOnly |
| RT6 | Medium | ResultActionsSection button count tests may break if export stuffed into same component without care | Accept | Prefer dedicated export button outside pure revise/new actions OR update tests |

### Applied plan adjustments
- Phase 1: explicit normalize helpers for criterion bullet unions
- Phase 4: hasExportableContent definition refined (exclude pure no-response-only empty shells)
- Phase 3: Export button as separate component; do not break `ResultActionsSection` revise/new button counts

### Whole-Plan Consistency Sweep
- Decision delta applied to phases 1, 3, 4
- Unresolved contradictions: 0

<!-- slug: export-pdf-grading-result -->
