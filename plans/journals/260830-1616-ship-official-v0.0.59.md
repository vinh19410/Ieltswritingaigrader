---
title: Ship develop → main — v0.0.59
date: 2026-08-30
summary: "Promote develop → main v0.0.59: fix banner cảnh báo sai cho bài sạch trên khối annotated essay (issue #257, PR #260 commit f85f5f9). Root cause: AnnotatedEssaySection render banner `grading.noMatchedAnnotations` khi matchedCount === 0, nhưng state đó cũng xảy ra khi API trả `errors: []` (bài band 9 không lỗi, hoặc alignGrammarErrorsToEssay drop hết paraphrased quote tại apps/api/src/grading/grading.service.ts:274) — UI conflated 'nothing exists' với 'match failed'. Fix thuần web display layer, không đổi API contract: card branch trên model.items.length === 0 → message trung tính qua i18n key mới grading.noErrorAnnotations, giữ legacy branch cho kết quả pre-alignment. Validation: 1519/1519 test, build+typecheck 8/8, review 0 critical / 5 informational, browser retest 2 kịch bản pass trên develop@f85f5f9."
---

# Ship: develop → main — v0.0.59

**Date**: 2026-08-30 16:16
**Severity**: Medium
**Component**: apps/web `AnnotatedEssaySection` (grading-results-feedback-sections.tsx) + i18n vi/en; read-only liên quan tới server-side quote alignment `apps/api/src/grading/grading.service.ts`
**Status**: Resolved (ship chính thức, đóng issue #257; 2 follow-up nhỏ còn treo, xem Risks)

---

## What Ships

Promote develop → main, bump 0.0.58 → 0.0.59, đóng issue #257. Fix đã land trên develop qua PR #260 (commit `f85f5f9`) trước đó; bản ship này đưa nó tới prod:

- **Empty-state tách riêng cho annotated essay**: khi `model.items.length === 0` (API trả `errors: []`), card hiển thị message trung tính qua i18n key mới `grading.noErrorAnnotations` (vi: "Chưa có chú thích nào cho bài viết này." / en: "No inline annotations are available for this essay.") — không warning icon.
- Legacy branch `items > 0 && matchedCount === 0` giữ nguyên: kết quả pre-alignment cũ mà match thất bại thật vẫn hiện banner cảnh báo như trước.
- Matching logic không đụng vào. Không đổi API contract.

## The Brutal Truth: Root Cause

Prod v0.0.58 chấm một bài Task 1 band 9, sạch bóng, không một lỗi nào — và hệ thống đáp lại bằng banner cảnh báo "Chưa khớp được chú thích inline trong bài." Cái Cay đắng nhất: user giỏi nhất nhận được thông báo tệ nhất. Bài tốt nhất trong hệ thống bị gắn nhãn nghe như grader đã hỏng.

Nguyên nhân là một boolean nói dối: `AnnotatedEssaySection` render banner bất cứ khi nào `matchedCount === 0`, nhưng `matchedCount` bằng 0 trong **hai** tình huống khác nhau về bản chất — (1) API trả `errors: []` vì bài sạch, hoặc (2) `alignGrammarErrorsToEssay` (gọi tại `apps/api/src/grading/grading.service.ts:274`) drop hết annotation do quote paraphrase không align được. Schema cho phép `errors` rỗng hợp lệ. UI gộp "không có gì tồn tại" với "match thất bại" vào một nhánh hiển thị duy nhất. Đây không phải bug của API — đây là bug của một state flag UI bao phủ hai server-state phân biệt mà không ai đặt câu hỏi "state này thực sự nghĩa là gì?".

## Fix (plan `plans/260829-1652-fix-inline-annotation-empty-errors-banner/`)

- Card branch trên `model.items.length === 0` → message trung tính muted, tách hoàn toàn khỏi nhánh match-failure.
- i18n key mới `grading.noErrorAnnotations` cho cả vi + en (`common.json`); key cũ `grading.noMatchedAnnotations` giữ nguyên cho legacy branch.
- Test mới `apps/web/test/grading-annotated-essay-empty-state.test.tsx` — 4 tests, gồm cả integrity check với locale file thật.
- Fix nằm 100% ở display layer: không migration, không contract change, không đụng matching.

## Validation

- `pnpm test:ci`: **1519/1519** pass (api 1131, web 258 gồm 4 test mới, contracts 128).
- Deploy-workflow contract pass; turbo build + typecheck **8/8**.
- Pre-landing review: **0 critical / 5 informational** — locale-coverage gaps (test-only) và dead code có sẵn `getUnmatchedErrors`; không cái nào blocking.
- Browser retest trên `develop@f85f5f9` (`plans/reports/ui-retest-20260830-issue-257.md`): kịch bản A bài sạch band 8.0 → message trung tính, hết banner; kịch bản B bài 14 lỗi thật → badge "14 trường hợp" + 10 highlight inline, không banner, không message trung tính.

## Decisions (khóa lại, đừng đảo ngược silently)

- Fix ở web display layer, KHÔNG đổi API contract — server trả `errors: []` là hành vi hợp lệ; chỉ cách UI diễn giải state đó là sai.
- Giữ legacy banner cho `items > 0 && matchedCount === 0` — match-failure thật vẫn cần cảnh báo; không xóa tín hiệu.
- `ak plan migrate` bị skip cho plan dir trên (không import vào local plan store vì không link được `--linked-pr` index) — cosmetic, plan đã finalized ở file level.

## Risks / Open Questions

- Test mới assert key `grading.noErrorAnnotations` **tồn tại** trong locale file, chưa assert render copy en trên DOM — một follow-up test nhỏ.
- Dead code `getUnmatchedErrors` trong `essay-annotation-view.tsx` (pre-existing, review informational) — đáng dọn trong PR sau.
- Kết quả pre-alignment cũ trong DB vẫn đi đúng legacy banner branch — hành vi cố ý, nhưng cần nhớ khi đọc code: hai key i18n song song là thiết kế, không phải quên xóa.

AgentWiki publish skipped — file local là nguồn truth.

---
Status: DONE
Summary: Ship v0.0.59 chính thức (develop → main) đóng issue #257 — tách empty-state "không có lỗi" khỏi "match thất bại" ở AnnotatedEssaySection, thuần display layer, toàn bộ 1519 test + retest 2 kịch bản browser pass.
Concerns/Blockers: 2 follow-up nhỏ còn mở — assert render copy en trên DOM, và dọn dead code `getUnmatchedErrors` trong essay-annotation-view.tsx.
