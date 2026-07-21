---
title: "Export PDF HTML print report"
description: "Replace jspdf text dump with linearized HTML print report + client capture for one-click PDF that matches WriteBuddy web visual language."
status: pending
priority: P1
effort: "1d"
tags: [web, grading, pdf, export, html2canvas, tdd]
created: 2026-07-21
source_issue: "https://github.com/vinh19410/Ieltswritingaigrader/issues/58"
branch: "feat/export-pdf-html-print-report"
ship_mode: beta
route: feature
---

# Export PDF HTML print report

## Overview

Owner signed-in, viewing grading result (single or Full Test), clicks **Export PDF** → one-click offline PDF. PDF is a **linearized print report** using WriteBuddy web visual language (brand header, overall score emphasis, criteria cards + band colors/bars, feedback/essay/errors/rewrite sections) — **not** plain `jspdf` line text.

Source of truth: GitHub #58 (accepted brainstorm A2). Prior ownership/Full Test merge rules stay from v1 PDF export (#56 / `plans/260721-2024-export-pdf-grading-result/`).

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Shared band color helpers aligned with web score UI + unit tests | P1 |
| 2 | React linearized print layout from pure `PdfExportDocument` | P1 |
| 3 | Client capture → multi-page A4 PDF via dynamic import (`html2canvas` + `jspdf`) | P1 |
| 4 | Keep visibility gate, pure builders, filename, Full Test merge, i18n CTA | P1 |

## Constraints / Decisions (locked)

| Topic | Decision |
|-------|----------|
| UX | One-click download (keep CTA); no browser print dialog as primary path |
| Fidelity | Linearized print report (tokens/cards/colors); **not** interactive clone (tabs/hover/annotation) |
| Stack | Vite SPA `apps/web`; client-side only v1 |
| Model | Keep pure `PdfExportDocument` + builders + visibility helpers/tests |
| Who exports | Signed-in owner, `!readOnly`, has exportable content |
| Full Test | 1 combined PDF: Overall (Task2 double-weighted) + Task1 + Task2 |
| Capture lib | **`html2canvas` + existing `jspdf`** multi-page slice (not `@react-pdf/renderer`, not server Playwright) |
| Text select | Raster text OK in v1 |
| Optional fields | Skip empty sections; no crash |
| Bundle | Dynamic import capture/PDF libs on click only |
| Theme | Light theme print only v1 |
| Unicode VI | Prefer system/`Noto Sans` web font in print DOM; smoke manually |

## Non-goals

- Live DOM snapshot of interactive `GradingResults`
- Browser print dialog primary path
- `@react-pdf/renderer` rewrite
- Server PDF / selectable-text B2B
- Batch history, email, watermark, DOCX
- Guest/shared export
- Dark-mode print variant
- Chart Task 1 image in PDF

## Architecture

```text
UI Export button (unchanged gate)
  → build PdfExportDocument (pure builders unchanged)
  → mount off-screen GradingResultPrintReport (React + Tailwind tokens)
  → dynamic import html2canvas + jspdf
  → capture full height → slice A4 pages into jspdf → save writebuddy-grading-{mode}-{stamp}.pdf
  → unmount host
```

### Why not live DOM capture

Interactive result uses Tabs for criteria and optional collapsed rewrite. Print must show **all** criteria full stack independent of open tab.

### Capture pipeline (phase 4)

1. Create fixed-width host (~794px ≈ A4 @ 96dpi) off-screen (`position:fixed; left:-10000px` or similar).
2. `createRoot` render `<GradingResultPrintReport document={model} labels={ui} />`.
3. Wait fonts/layout (rAF + optional `document.fonts.ready`).
4. `html2canvas(host, { scale: 2, useCORS: true, backgroundColor: '#ffffff' })`.
5. Slice canvas vertically by A4 aspect into `jspdf` pages; `doc.save(filename)`.
6. Unmount + remove host in `finally`.
7. Timeout guard (~30–45s) → reject → button toast.error (existing).

### Files

| Action | Path |
|--------|------|
| Create | `apps/web/src/app/components/grading-band-color.ts` |
| Create | `apps/web/src/app/components/grading-band-color.test.ts` or `apps/web/test/grading-band-color.test.ts` |
| Create | `apps/web/src/app/components/grading-result-print-report.tsx` |
| Create | `apps/web/test/grading-result-print-report.test.tsx` (props → section presence pure mapping if extract helper) |
| Create | optional pure `mapPdfDocumentToPrintSections` if needed for testability |
| Modify | `apps/web/src/app/components/grading-result-pdf-export.ts` — replace line-writer |
| Modify | `apps/web/src/app/components/grading-results-score-sections.tsx` — import shared band helpers |
| Modify | `apps/web/package.json` — add `html2canvas` |
| Keep | model + visibility + export button public API |

## Phases

| # | Phase | Status | Depends |
|---|-------|--------|---------|
| 1 | [Scaffold deps + capture contract tests](./phase-01-start.md) | Pending | — |
| 2 | [Band color helpers + tests](./phase-02-band-color-helpers-tests.md) | Pending | 1 |
| 3 | [Print report React layout](./phase-03-print-report-react-layout.md) | Pending | 2 |
| 4 | [HTML capture multi-page PDF download](./phase-04-html-capture-multi-page-pdf-download.md) | Pending | 3 |
| 5 | [Wire export + regression tests](./phase-05-wire-export-regression-tests.md) | Pending | 4 |

## TDD Strategy

1. Red: unit tests for band color thresholds and print section presence mapping.
2. Green: implement helpers + layout.
3. Red/Green: export module smoke with mocked `html2canvas`/`jspdf` (no real canvas in node if flaky — mock dynamic imports).
4. Keep existing model/visibility tests green without behavior change.
5. Manual smoke: single + full-test export, VI text, multi-page long essay.

## Success Criteria (issue AC)

- [ ] Export PDF only for signed-in owner + not readOnly + has exportable content
- [ ] One-click → `writebuddy-grading-{mode}-{stamp}.pdf` (no print dialog primary)
- [ ] Visual: brand header + date/mode; overall band emphasis; 4 criteria cards + band bar/colors; strengths/improvements/suggestions hierarchy
- [ ] Prompt + essay + capped top errors + improved essay when present; skip optional empties
- [ ] Full Test: one PDF Overall + Task1 + Task2 (unavailable sections when partial)
- [ ] Linearized: all criteria full (no tabs); independent of interactive DOM state
- [ ] VI glyphs not broken in visual (manual smoke)
- [ ] Pure builders + visibility unit tests still pass; renderer smoke no crash on empty optionals
- [ ] Capture/PDF libs via dynamic import

## Risks

| Risk | Mitigation |
|------|------------|
| Multi-page mid-card cut / blur | A4 width host, scale 2, `break-inside: avoid` on cards; manual Full Test smoke |
| Capture memory/timeout | Dynamic import; existing loading CTA; timeout reject; toast error |
| Visual drift | Shared `getBandColorClass` from score sections |
| html2canvas oklch/filter gaps | Prefer Tailwind solid utility classes on print host; light theme |
| Node test env no canvas | Mock dynamic imports in unit tests |

## Out of scope follow-ups

- Server HTML→PDF selectable text
- Chart Task 1 in PDF
- Shared-link export
- Dark print theme

## Validation Log

### Locked decisions (from issue #58 — no re-interview)

- UX: one-click download
- Fidelity: linearized A2 HTML print report + capture
- Lib: html2canvas + jspdf multi-page (chốt in plan; smoke multi-page)

### Verification Results (pre-cook codebase check)

- Claims checked: 12
- Verified: 12 | Failed: 0 | Unverified: 0
- Tier: Full (5 phases)
- Evidence:
  - `apps/web/src/app/components/grading-result-pdf-export.ts` — jspdf line-writer + dynamic import
  - `apps/web/src/app/components/grading-result-pdf-export-model.ts` — pure document model
  - `apps/web/src/app/components/grading-result-pdf-export-visibility.ts` + tests
  - `apps/web/src/app/components/grading-result-export-button.tsx` — CTA + gate
  - `apps/web/src/app/components/grading-results-score-sections.tsx:18-24` — local `getBandColor`
  - `apps/web/package.json` — `jspdf` present; no `html2canvas` yet
  - Filename pattern `writebuddy-grading-${mode}-${stamp}.pdf` in export module

## Red Team Review

| ID | Severity | Finding | Disposition | Resolution |
|----|----------|---------|-------------|------------|
| RT1 | High | Off-screen React mount may paint before styles/fonts load → blank/partial PDF | Accept | Wait `document.fonts.ready` + double `requestAnimationFrame` before capture (phase 4) |
| RT2 | High | html2canvas fails on unsupported CSS → silent empty canvas | Accept | Solid Tailwind utilities only on print host; assert canvas width/height > 0 before slice |
| RT3 | Medium | Concurrent double-click export races two hosts | Accept | Button already disables while `exporting`; keep that path; no extra mutex needed |
| RT4 | Medium | Multi-page slice mid-glyph blur | Accept | scale:2; accept v1 quality; break-inside avoid best-effort |
| RT5 | Low | Removing Noto VFS breaks text path if capture fails fallback | Reject | No text fallback; fail to toast (issue A2) |
| RT6 | Medium | createRoot in unit tests without jsdom DOM | Accept | Mock createRoot/html2canvas/jspdf in node tests; optional skip if no document |
| RT7 | Low | Refactor score sections risks visual reg | Accept | Threshold unit tests lock colors |

### Whole-Plan Consistency Sweep

- Lib choice consistent: html2canvas + jspdf across plan.md + phases 1/4.
- Model/visibility remain unchanged across all phases.
- Public API `renderAndDownloadGradingPdf` unchanged.
- No unresolved contradictions.

**Red-team status:** complete — ready for cook.

<!-- slug: export-pdf-html-print-report -->
