# Brainstorm: Export PDF grading result

Date: 2026-07-21  
Status: **Accepted** — ready for `/ak:plan` then `/ak:cook`

## Outcome

Owner đã login, đang xem result chấm bài (single hoặc Full Test), bấm **Export PDF** → tải một file PDF offline (WriteBuddy branding) chứa band scores + feedback cốt lõi + essay, dùng để lưu/in/gửi giáo viên.

## Constraints

- Stack: Vite SPA (`apps/web`) + NestJS API; **chưa có** PDF export libs.
- Result UI: `GradingResults` (+ Full Test summary). Payload: `gradingResponseSchema` / Full Test task results.
- Auth: Clerk; share URL đã có — PDF là kênh offline **bổ sung**, không thay share.
- Essay text đôi khi chỉ có trên màn hình (flow store không luôn persist essay).
- Guest / shared read-only: **không** export.
- VPS memory + web bundle: ưu tiên client-side structured PDF, dynamic import lib.

## Non-goals (v1)

- Pixel-perfect clone UI tương tác (tabs, annotation colors 1:1).
- Full competitor DOCX dump (mọi sub-criteria VI dài, toàn bộ paragraph rewrite tables).
- Batch export history, email PDF, DRM/watermark phức tạp.
- Server-side `GET .../export.pdf` (để v2 nếu B2B bulk cần).
- Export cho guest hoặc viewer shared page.

## Acceptance criteria

1. Nút **Export PDF** chỉ hiện khi user **đã login** và là **owner** của result/submission đang xem.
2. Single-task result: tải 1 PDF “study report” gọn (header, overall, 4 criteria, strengths summary nếu có, prompt+essay, top errors, rewrite nếu đã load).
3. Full Test: **bắt buộc 1 PDF gộp** — Overall (Task2-double-weighted), Task 1 section, Task 2 section; không chỉ export từng tab.
4. Thiếu optional fields (rewrite, vocab, strengthsSummary) không crash; export partial.
5. Không hiện nút trên shared read-only / guest.
6. Unit tests cho pure PDF content builder (single + full-test merge).
7. i18n EN/VI cho label nút + toast lỗi/success.

## Decisions (user-confirmed)

| # | Question | Decision |
|---|----------|----------|
| 1 | Content scope | **R — report gọn** (scores + feedback + essay + errors; rewrite nếu có) |
| 2 | Who can export | **Chỉ owner đã login** |
| 3 | Full Test | **1 PDF gộp Overall bắt buộc** (không chỉ per-task v1) |

## Chosen approach

**Client-side structured PDF** (`jspdf` + Unicode font subset, hoặc `@react-pdf/renderer` — chốt trong plan).

- Build từ data đã có trên client; dynamic import khi bấm Export.
- Single path: `GradingResult` + question + essayContent.
- Full Test path: merge `task1Result` + `task2Result` + overall band helper hiện có (`fullTestOverallBand`) + both essays/questions.
- Gate: Clerk signed-in **và** ownership (có `submissionId` thuộc user, hoặc full-test session của owner logged-in; **không** trên `readOnly` shared view).

### PDF outline (v1)

1. Header WriteBuddy + export date + mode (Single / Full Test)
2. Full Test only: Overall band (T2-weighted) + Task1/Task2 band chips
3. Per task section(s): task/type, prompt, overall band, word count warning
4. 4 criteria: band, description, strengths/weaknesses/suggestions (text)
5. Strengths summary (optional)
6. Essay body (plain)
7. Top inline errors (capped)
8. Improved essay if present
9. Footer AI disclaimer

### Likely touch points

- `apps/web/src/app/components/grading-result-pdf-export.ts` (pure builder)
- `apps/web/src/app/components/grading-result-export-button.tsx`
- `grading-results-feedback-sections.tsx` / `GradingResults.tsx`
- `full-test-results.tsx` / `full-test-results-summary.tsx` (combined export CTA)
- i18n locales
- Unit tests under `apps/web`

## Risks

| Risk | Mitigation |
|------|------------|
| Vietnamese font broken | Embed Noto/Inter subset; test VI strings |
| Full Test missing one task / partial | Section “unavailable” + still export overall if computable; disable only if zero graded content |
| Ownership gate ambiguous for in-memory result without submissionId | Plan must define: logged-in + not readOnly + (submissionId for history OR current session result for just-graded) |
| Rewrite not loaded | Skip section; optional toast |
| Bundle size | Dynamic import PDF lib on click |

## Out of scope follow-ups

- Server PDF for B2B
- Email attach
- Chart image Task 1 in PDF
- Export from shared link

## Next workflow

`/ak:plan` → `/ak:cook` using this contract.
