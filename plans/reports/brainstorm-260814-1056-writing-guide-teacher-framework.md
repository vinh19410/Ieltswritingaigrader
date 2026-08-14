# Brainstorm — Nâng "Hướng dẫn viết bài" theo framework giáo viên IELTS

**Date:** 2026-08-14 | **Branch:** develop | **Mode:** --advice (kongming supervised) | **Next:** ak-plan → ak:cook

## Contract

**Outcome:** Panel "Hướng dẫn viết bài" (writing-guide) sinh scaffold giàu theo framework giáo viên cho **Task 2**: Intro (gợi ý paraphrase đề + thesis trả lời câu hỏi), Body 1 & Body 2 (topic sentence + chuỗi Idea/Explain/Example/Effect + collocation nhúng theo đoạn), Conclusion, và mục Paraphrasing (chuỗi biến đổi câu). Theo đúng đề bài, cache lại.

**Constraints:**
- Giữ pattern getOrGenerate + cache-trong-doc question + AiUsageLogService.
- Model reasoning (JSON mode); giữ fallback tĩnh khi AI lỗi.
- Không đụng nhánh grading và sample-essay.
- Web + API deploy đồng thời từ monorepo (không có client cũ giữ contract cũ lâu dài).

**Non-goals:**
- Không thay sample-essay (bài mẫu band 7 vẫn riêng).
- Không thêm IPA vào collocation lần này (defer — scope mở rộng riêng).
- Không nâng cấp Task 1 lần này (giữ guide ngắn cũ cho Task 1).
- Không xây trình soạn/lưu nháp; không đổi luồng chấm điểm.

**Acceptance:**
- Chọn 1 đề Task 2 → panel hiện đủ 5 khối theo framework, có gợi ý paraphrase + collocation nhúng theo body.
- Đề Task 1 vẫn dùng guide ngắn cũ (không vỡ).
- Cache lần 2 không gọi lại AI; version cũ tự regenerate.
- JSON không cắt cụt (finish_reason check); test + typecheck xanh.

## Quyết định người dùng (chốt)

1. **Phạm vi:** CHỈ Task 2 trước. Task 1 giữ guide ngắn cũ.
2. **IPA collocation:** Chưa cần, làm sau. Giữ shape `{phrase, meaning}`.
3. **Bố cục:** Giữ panel collocation riêng (tra cứu lúc đang gõ) + nhúng thêm collocation vào guide (lúc lập dàn ý).
4. **Nạp cache:** Prewarm toàn bộ câu Task 2 published trước khi release FE.

## Hướng kỹ thuật (kongming counsel — GO)

- **Nâng cấp writing-guide TẠI CHỖ**, không tạo endpoint song song.
- **Versioned cache** `GUIDE_SCHEMA_VERSION`: cache thiếu/cũ version → regenerate như cache-miss. Không big-bang `$unset` (bài học vụ 503).
- **Schema 1 envelope, section đa hình** (discriminated union `kind`): `paragraph-scaffold` (topic sentence + steps idea/explain/example/effect + collocations), `paraphrasing-chain` (mảng chuỗi), `generic` (shape cũ = đường lùi cho Task 1 + fallback).
- **1 lần gọi AI** sinh cả scaffold + collocation nhúng (không gọi CollocationService lần hai). Body collocations dùng chung shape `{phrase, meaning}`.
- **Nâng `max_completion_tokens` 6000 → 12000** (tiền lệ grading.service.ts:127).
- **Check `finish_reason === 'length'` trước `JSON.parse`** — lỗ hiện hữu writing-guide.service.ts:122; fail có tên rõ.
- **Validate zod** trong contracts thay vì cast tay.
- **Giữ fallback tĩnh** Task1Guide/Task2Guide (safety net — guide không 503 kiểu sample-essay).
- **Command `prewarm-writing-guide`** (mẫu prewarm-sample-essay): dry-run đếm → `--apply`; chạy prod trước release. Chỉ scope Task 2 published.
- Alert/đo qua `ai_usage_log.success=false` type `writing_guide`.

## Blast radius (đã verify)

- Contract: `packages/contracts/src/writing-question-contracts.ts:58` (WritingGuideSection).
- API: `apps/api/src/writing-questions/writing-guide.service.ts` (prompt buildPrompt Task 2 nhánh; budget dòng 90; parse dòng 122-131).
- FE 4 file: api-client, server-state-query-options, EssaySubmission, essay-submission/writing-guide-panel.tsx (AIGuide render — cần render section đa hình mới).

## Rủi ro số 1 cần canh

**Truncation/JSON hỏng ở cache miss** với reasoning model — âm thầm: user thấy fallback nghèo, ta đốt AI cost cho call fail lặp. Chốt chặn: nâng budget + finish_reason + prewarm trước release + alert trên ai_usage_log.

## Unresolved questions

1. Số câu Task 2 published thực tế trên prod (để ước lượng cost prewarm) — cần đếm khi vào plan.
2. Prewarm chạy theo lô ưu tiên (câu có traffic) hay tất cả một lượt — quyết định khi biết cost.
