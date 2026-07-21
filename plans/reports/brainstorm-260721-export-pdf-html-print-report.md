# Brainstorm: Export PDF HTML print report (giao diện đẹp như website)

Date: 2026-07-21  
Status: **Accepted** — ready for `/ak:plan` then `/ak:cook`  
Supersedes visual non-goal of: `plans/reports/brainstorm-260721-2020-export-pdf-grading-result.md` (content gate/ownership/Full Test merge **giữ**)

## Outcome

Owner đã login, đang xem grading result (single hoặc Full Test), bấm **Export PDF** → **one-click** tải file PDF offline. PDF là **linearized print report** mang visual language WriteBuddy trên web (header brand, overall score nổi, criteria cards + band colors/bars, sections feedback + essay + top errors + rewrite nếu có) — **không** còn dump text thuần từ `jspdf` lines.

## User decisions (locked)

| # | Question | Decision |
|---|----------|----------|
| 1 | UX export | **One-click** tải file (giữ CTA hiện tại) |
| 2 | Fidelity UI | **Linearized** print report (cùng design tokens/cards/màu; **không** clone interactive: tabs, hover, annotation scroll) |

## Constraints

- Stack: Vite SPA `apps/web`; client-side only (v1).
- **Giữ** pure document model: `PdfExportDocument` + `buildSingleGradingPdfDocument` / `buildFullTestGradingPdfDocument`.
- **Giữ** visibility gate: `shouldShowExportPdfAction` — signed-in owner, `!readOnly`, has exportable content; **không** trên shared/guest.
- Full Test: **1 PDF gộp** Overall (Task2 double-weighted) + Task1 + Task2 sections.
- Unicode VI: font/CSS phải render được tiếng Việt.
- Optional fields (rewrite, strengthsSummary, vocab…): skip section, không crash.
- Bundle: dynamic import PDF/capture libs on click (không nhét vào initial graph).
- Content scope report gọn như v1 ship: scores + feedback cốt lõi + essay + top errors (cap) + improved essay nếu có.

## Non-goals

- Screenshot nguyên màn `GradingResults` interactive (tabs, annotation highlight 1:1, scroll/hover).
- Browser print dialog / “Save as PDF” only path (đã chọn one-click).
- `@react-pdf/renderer` reimplementation (không reuse HTML/CSS web).
- Server-side Playwright/Puppeteer `GET .../export.pdf` (v2 nếu cần text selectable + in ấn B2B).
- Batch history export, email attach, watermark/DRM, DOCX.
- Export guest hoặc shared read-only.
- Text-selectable PDF bắt buộc (A2 capture có thể rasterize text — chấp nhận v1).

## Acceptance criteria

1. Nút **Export PDF** vẫn chỉ hiện owner signed-in + not `readOnly` + has exportable content.
2. One-click → file `writebuddy-grading-{mode}-{stamp}.pdf` tải về (không mở print dialog làm path chính).
3. PDF visual: header WriteBuddy + date/mode; overall band nổi (chip/radial-style hoặc tương đương print); 4 criteria dạng card + band + bar/màu theo band scale web; sections strengths / improvements / suggestions rõ hierarchy.
4. Có prompt + essay + top errors (capped) + improved essay nếu model có; missing optional → skip.
5. Full Test: 1 PDF gộp Overall + Task1 + Task2 (unavailable/no-response section khi partial).
6. Linearized: **tất cả** criteria hiện full (không tab); không phụ thuộc DOM interactive đang mở trên màn hình.
7. VI không vỡ glyph trong visual (smoke manual).
8. Unit tests pure builders + visibility **vẫn pass**; renderer smoke không crash khi optional rỗng.
9. Capture/PDF lib load qua dynamic import.

## Evidence (repo, 2026-07-21)

| Item | Path / note |
|------|-------------|
| Text renderer hiện tại | `apps/web/src/app/components/grading-result-pdf-export.ts` (`jspdf` write lines) |
| Pure model | `apps/web/src/app/components/grading-result-pdf-export-model.ts` |
| Visibility | `apps/web/src/app/components/grading-result-pdf-export-visibility.ts` |
| CTA | `apps/web/src/app/components/grading-result-export-button.tsx` |
| Mount single / full-test | `GradingResults.tsx`, `full-test-results.tsx` |
| Web visual reference | `grading-results-score-sections.tsx`, `RadialScoreDisplay`, Card/Badge, band colors |
| Dep | `jspdf` already in `apps/web/package.json` |
| Prior v1 plan | `plans/260721-2024-export-pdf-grading-result/` — non-goal pixel-perfect **đảo một phần** bởi report này |

## Chosen approach

**A2 — HTML linearized print report + client capture → one-click PDF**

```text
UI Export button (giữ gate)
  → build PdfExportDocument (giữ pure builders)
  → mount off-screen React print layout (Tailwind/shadcn tokens, A4 width)
  → dynamic import html2canvas / html2pdf (hoặc html2canvas + jspdf multi-page)
  → download .pdf
```

### Print layout principles

1. **Linearized**: full criteria stack; no Tabs; no interactive annotation UI.
2. **Design tokens từ web**: band color scale (≥8 green … ≤5 red), Card-like blocks, typography hierarchy, WriteBuddy header/footer disclaimer.
3. **Off-screen / portal**: render từ model, **không** snapshot DOM live result (tránh phụ thuộc tab đang active / rewrite chưa expand).
4. **Page breaks**: `break-inside: avoid` trên card sections; cap errors như model hiện tại.
5. **Text-as-image acceptable v1** (hệ quả html2canvas); document trong plan.

### Likely touch points

**Create**

- `apps/web/src/app/components/grading-result-print-report.tsx` (React print layout)
- Optional: `grading-result-print-report-styles` nếu tách CSS print helpers
- Tests cho layout props mapping từ `PdfExportDocument` nếu pure helper tách

**Modify**

- `apps/web/src/app/components/grading-result-pdf-export.ts` — thay line-writer bằng HTML render + capture
- `apps/web/package.json` — thêm `html2canvas` / `html2pdf.js` (chốt lib trong plan)
- Có thể giữ `jspdf` nếu multi-page compose qua jspdf + canvas pages

**Keep unchanged (unless AC needs)**

- `grading-result-pdf-export-model.ts` (+ tests)
- `grading-result-pdf-export-visibility.ts` (+ tests)
- Export button public props / i18n keys (có thể bổ sung toast nếu capture fail)

## Alternatives rejected (this round)

| Approach | Why not now |
|----------|-------------|
| A1 browser print dialog | User chốt **one-click** |
| B `@react-pdf/renderer` | Không reuse HTML/CSS web; kém “y chang website” |
| C Server Playwright PDF | Ops/memory VPS; deferred v2 (text selectable + fidelity) |
| Snapshot live `GradingResults` | Fragile (tabs/annotation); user chốt linearized |

## Risks

| Risk | Mitigation |
|------|------------|
| Multi-page cắt giữa card / blurry | A4 fixed width, scale 2, break-inside avoid; manual smoke Full Test long essay |
| Capture memory / timeout | Dynamic import; loading state sẵn có; toast error; timeout guard |
| Visual drift vs web | Shared band color helpers (extract nếu cần); không fork palette |
| Text không select/search trong PDF | Accept v1; v2 server PDF hoặc print-CSS path nếu teacher yêu cầu |
| html2canvas CSS gaps (oklch, filters) | Prefer solid colors / computed styles; test light theme only v1 |

## Out of scope follow-ups

- Server HTML→PDF (selectable text)
- Chart Task 1 image in PDF
- Export from shared link
- Dark-mode print variant

## Next workflow

`/ak:plan` → `/ak:cook` với slug gợi ý: `export-pdf-html-print-report`.

Source of truth cho delivery: report này + prior ownership/Full Test decisions trong `brainstorm-260721-2020-export-pdf-grading-result.md`.

## Open questions

- None blocking — lib capture cụ thể (`html2pdf.js` vs `html2canvas`+`jspdf`) chốt trong plan bằng smoke multi-page.
