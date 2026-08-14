# Journal — Plan: Writing Guide Task 2 Teacher Framework Scaffold

**Date:** 2026-08-14 | **Branch:** develop | **Type:** plan (brainstorm → ak-plan, kongming-supervised)

## Bối cảnh

User muốn nâng "gợi ý cách viết" theo framework giáo viên IELTS (Intro paraphrase+thesis, Body Idea/Explain/Example/Effect + collocation, Conclusion, Paraphrasing chains), kèm PDF MS.CHINIELTS.

## Phát hiện chính (scout)

- Yêu cầu chính là **nâng cấp panel writing-guide có sẵn** (`GET /writing-questions/:id/writing-guide`), không phải feature mới. Panel hiện quá sơ sài.
- Đã có hạ tầng tái dùng: `runValidatedWritingGeneration` (retry/repair), `serializeUntrustedWritingData` (chống injection), `grading-output-script-sanitizer.ts` (chống non-Vietnamese leak — vá 2 ngày trước, commit `0c07eaff`), pattern versioned prewarm ở `sample-essay-framework.service.ts`.
- Framework user đưa là Task 2; PDF là Task 1. User chốt **chỉ Task 2** trước.

## Quyết định

- Nâng cấp tại chỗ + versioned cache nhẹ (không activate/rollback machinery như sample-essay vì guide có fallback tĩnh).
- Discriminated union schema (`kind`), 1 call AI + collocation nhúng, budget 12000 + finish_reason check.
- Chỉ Task 2, chưa IPA, giữ panel collocation riêng, prewarm toàn bộ trước release.

## kongming (2 vòng advisory)

- Vòng 1 (brainstorm): GO hướng nâng cấp tại chỗ.
- Vòng 2 (plan review): GO + 5 sửa đã áp: (1) truncated KHÔNG throw trong callModel (abort repair), (2) thêm `non_vi_script` validation, (3) FE bỏ `default: never` → fallback generic (res.json thô), (4) rollout API→prewarm→spot-check→web (không "đồng thời"), (5) merge P1-P3 một PR.

## Rủi ro #1

Non-Vietnamese script leak bị **cache vĩnh viễn** khi prewarm (tệ hơn grading vì transient → persistent). Mitigation: validation issue + repair + fail-không-cache + spot-check sau prewarm.

## Kết quả

Plan 4 phase, `ak plan validate` OK, issue [#185](https://github.com/vinh19410/Ieltswritingaigrader/issues/185) (`ready to review`). Cross-plan: `260608-1648-preseed-writing-guides` đánh dấu blockedBy (thay thế).

## Unresolved

1. Số câu Task 2 published prod (cost prewarm).
2. Prewarm một lượt hay theo lô.
