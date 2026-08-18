# Reviewer: Official ship v0.0.51 — pre-landing review

Date: 2026-08-18
Scope: `git diff origin/main...HEAD` trên `develop` (sau merge origin/main, c1445d8)
Reviewer: code-reviewer subagent (two-pass)
Verdict: **0 critical, 4 informational** — pass, ship tiếp.

## Pass 1 — Critical (all clear)

- **Gate semantics** — `GradingResults.tsx:203`: `question?.task !== "task2"`. `task` typed `'task1' | 'task2' | undefined` (`apps/web/src/app/api-client.ts:42`, `QuestionSummary` tại `apps/web/src/app/app-flow-store.ts:19-25`). `undefined !== "task2"` = true → section vẫn render khi thiếu question context. Fail-open confirmed, type-safe.
- **Coverage** — `GradingSentenceCorrectionsSection` đúng 1 render site (`GradingResults.tsx:204`), 1 definition (`grading-sentence-corrections-section.tsx:50`). `sentenceCorrections` không xuất hiện ở renderer nào khác trong apps/web. Cả 5 surface — live (`routes/_app/results.tsx:35`), submission detail (`submission-detail-view.tsx:27`), admin detail (`admin-submission-detail-view.tsx:24`), shared view (`routes/shared.$shareToken.tsx:78`), Full Test (`full-test-results.tsx:43`) — render qua `GradingResults`, mọi call site đều truyền `question` có `task`. Không bypass.
- **Security** — pure conditional render, không input handling / auth path / injection surface. Data vẫn persist và feed vào rewrite (`apps/api/src/grading/grading-rewrite.service.ts:118`) — khớp claim trong comment.

Verification nền: `tsc --noEmit` PASS, web unit 202/202 PASS (chạy độc lập bởi reviewer).

## Pass 2 — Informational (4)

1. `GradingResults.tsx:196` — rationale "rewrite đã hiện thực các sửa câu" không hold trên 2 surface: admin view strip `fullEssayRewrite`/`submissionId` theo policy (`admin-grading-result-helpers.ts:13-19`; `grading-full-essay-rewrite-section.tsx:80` return null khi thiếu cả hai), shared view chỉ có rewrite khi cache tồn tại (`apps/api/src/shared-submissions/shared-submissions.service.ts:387-395`). Trên các surface đó, Task 2 giờ không hiện bảng sửa câu lẫn rewrite. → **Product-intent question, đã surface trong PR "Việc cần người xử lý"** — không đổi code.
2. `apps/web/test/grading-results-paragraph-feedback.test.tsx` — thiếu guard riêng cho gate mới (regex cũ match chung). → **Đã fix trong commit `e0e9e93`**: thêm composition guard `question\?\.task !== "task2" && \(\s*<GradingSentenceCorrectionsSection`. Focused file 5/5 pass.
3. `GradingResults.tsx` comment cũ claim "keeps the section for any non-task2 data" — không đúng vì `sentenceCorrections` chỉ tồn tại trên Task 2 (Task 1 bị strip, `grading-response-validation.ts:219-230`); fail-open case thực tế chỉ là unknown/missing question context. → **Đã fix trong commit `e0e9e93`** (trim comment).
4. `"task2"` literal xuất hiện 2 lần — nhất quán với idiom gate paragraphFeedback liền kề và literal typing ở `grading-logic-analysis-section.tsx:133`. Chấp nhận, không đổi.

## Docs accuracy

- `docs/system-architecture.md` (ef619df): câu cập nhật khớp behavior thực.
- Journal feature file (`plans/journals/2026-08-18-hide-task-2-sentencecorrections-section-in-result-ui.md`): các claim đều verified — single render point, mọi call site truyền task, rewrite feed, typecheck + 202/202.

## Unresolved questions

- Informational #1: owner xác nhận việc admin/shared-view (không rewrite cache) mất hoàn toàn sentence-level feedback trên Task 2 là chủ đích. Nếu không, hướng xử lý là hiển thị bảng khi `fullEssayRewrite` không available.
