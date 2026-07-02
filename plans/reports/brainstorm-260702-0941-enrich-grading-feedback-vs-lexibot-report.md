---
title: Enrich grading feedback response — competitor gap analysis (LexiBot)
date: 260702-0941
status: brainstormed
---

# Enrich grading feedback response vs LexiBot

## Summary

User request: hiện tại response chấm điểm của WriteBuddy "nghèo nàn" so với đối thủ, tham khảo mẫu `raw-data/IELTS Result.docx` (LexiBot). Brainstorm để lập roadmap tổng thể các gap cần đóng, chưa implement.

## Baseline hiện tại (sau đợt enrich 260701)

Đọc trực tiếp `packages/contracts/src/` (grading-contracts.ts), `apps/api/src/grading/grading-prompt-builder.ts`, `apps/api/src/grading/grading.service.ts`.

- Response: overallBand, 4 criteria (taskResponse/coherenceCohesion/lexicalResource/grammaticalRange), essay, errors, paragraphFeedback (optional)
- Mỗi criterion: band, description, strengths (>=2, quote-anchored), weaknesses (>=2, quote-anchored), suggestions (>=2), subCriteria (object key->number 0-10, task-specific keys)
- errors: category, count, examples[] {text, correction, explanation} — max 1 example/category, filtered qua `alignEssayQuoteToText`
- paragraphFeedback: paragraph enum (introduction/overview/body1/body2/conclusion), quote, comment (VN), rewrite (EN)
- Frontend: GradingResults.tsx, grading-results-score-sections.tsx, grading-results-feedback-sections.tsx, grading-results-inline-errors-section.tsx render các field trên. Không có vocab list, không có structural per-sentence feedback, không có full-essay rewrite, không có style-suggestion riêng biệt khỏi lỗi sai.

## Competitor sample (LexiBot, raw-data/IELTS Result.docx)

Extract text + comments.xml từ docx (essay chủ đề video game/handheld entertainment). Cấu trúc output gồm 6 tầng LexiBot có mà WriteBuddy chưa có:

1. **Structural feedback theo vai trò câu**: tách Introduction / Topic Sentence (mỗi thân bài) / Main Point 1-2-3 / Conclusion thành đơn vị riêng. Mỗi đơn vị: quote verbatim + nhiều tiêu chí đặc thù vai trò (Liên kết, Chặt chẽ với đề bài, Logic & Chiều sâu, Khái quát hóa quá mức...) mỗi tiêu chí có nhãn định tính + Nhận xét (bám quote) + Cách cải thiện (2-3 gợi ý) + rewrite riêng cho đúng đơn vị đó.
2. **Full-essay rewrite** ("Sample Essay" — viết lại nguyên bài ở band cao hơn).
3. **Vocabulary Enhancement / New Vocabulary**: 8-10 từ trích từ bài, mỗi từ có nghĩa VN + câu ví dụ điền-chỗ-trống.
4. **Inline paraphrase/style comments** (word/phrase-level, không chỉ lỗi sai): category tag (Grammar, Paraphrase Suggestion, Informal, Word choice/redundancy, Vocabulary Precision) + Impact (Minor/None) + giải thích ngắn.
5. **Nhãn định tính bám band descriptor gốc** cho từng sub-skill (VD "Chặt chẽ với đề bài: TẤT CẢ các phần của câu hỏi đã dc trả lời" — câu paraphrase trực tiếp từ IELTS band descriptor), khác subCriteria hiện tại (chỉ số 0-10 không nhãn).

## Ràng buộc kỹ thuật đã verify (không phải suy đoán)

Đọc trực tiếp `packages/contracts/src/grading-error-quote-alignment.ts` và `apps/api/src/grading-evals/grading-eval-feedback-metrics.ts`:

- Quote-alignment eval gate (95% threshold, hiện tại 90.8%, đang fail) **chỉ áp dụng cho `errors[].examples[].text`**. KHÔNG áp dụng cho `paragraphFeedback[].quote`, `strengths`/`weaknesses`.
- Cơ chế: `alignEssayQuoteToText` — normalized fuzzy match (NFKC, whitespace collapse, quote/dash equivalence, token-boundary check cho quote ngắn), không phải exact substring.
- Production tự động lọc bỏ error example không align (`alignGrammarErrorsToEssay`, silent drop) — response thực tế trên UI không hiện quote sai, chỉ giảm tỉ lệ giữ lại.
- Đợt enrich paragraphFeedback (260701) KHÔNG đi qua gate 95% này vì gate không check field đó → không cần chặn Gap 1/2 chờ verify gate cũ.
- Eval command: `pnpm --filter @writebuddy/api eval:grading --input <cases> --models gpt-4o-mini --repeat 2` cần `OPENAI_API_KEY`, sau đó `pnpm --filter @writebuddy/api score:grading-eval <output>`.
- Hệ quả: Gap 1 (sentence-level quote) và Gap 2 (style-suggestion quote) là quote MỚI, cần eval riêng đo alignment cho field mới, tái dùng `alignEssayQuoteToText` đã có sẵn.

## Approaches evaluated

### Gap 1 — Structural feedback theo vai trò câu
- A. Full parity LexiBot (chọn): tách intro/topic-sentence/main-point/conclusion, mỗi unit quote+criteria+rewrite riêng. Rủi ro quote-align cao nhất (sentence-level), token cost tăng nhiều nhất, schema+prompt+UI đổi nhiều nhất.
- B. Merge vào paragraphFeedback: thêm criteriaNotes vào paragraph feedback hiện có, không tách sentence-level. An toàn nhất nhưng mất điểm khác biệt chính.
- C. Hybrid: chỉ tách topic sentence làm unit riêng (ngắn, dễ quote chính xác), main-point giữ paragraph-level.

**Quyết định: A** (user chọn full parity).

### Gap 2 — Inline paraphrase/style suggestions
- A. Mảng riêng `styleSuggestions` (chọn): category, quote, suggestion, explanation, impact. Tái dùng `alignEssayQuoteToText` để lọc, tái dùng UI pattern InlineErrorsSection. Cap 6-8 item/bài.
- B. Gộp vào `errors` hiện có (thêm type+impact field). Ít đổi schema nhưng lẫn khái niệm lỗi sai/gợi ý nâng cấp, có thể nhiễu eval harness đếm lỗi.
- C. Paragraph-anchor thay verbatim — giảm rủi ro quote-align nhưng mất khả năng highlight chính xác.

**Quyết định: A** (user chọn mảng riêng, quote chặt).

### Gap 3, 4, 5 — mặc định đề xuất, chưa hỏi sâu approach

- Gap 3 (vocab list): field mới `vocabularyEnhancements` array {word, meaningVi, exampleSentenceWithBlank}. Free-generation, không cần quote-align.
- Gap 4 (full-essay rewrite): field mới `fullEssayRewrite: string`. Cảnh báo: tăng token nhiều nhất — nên xét làm on-demand/lazy (endpoint riêng gọi khi user bấm nút) thay vì luôn generate trong response chính.
- Gap 5 (band-descriptor labels cho subCriteria): đổi shape `subCriteria: {key: number}` → `{key: {score, label}}`. **Breaking change** lên field vừa ship 260701 đang có traffic — cần audit dữ liệu đã persist (MongoDB) trước khi đổi shape.

## Roadmap đã chốt

Thứ tự (mỗi gap = 1 plan riêng, không share code path):

1. **Gap 3 + Gap 4** (song song, additive-only, không đụng quote-align gate) — quick win.
   - Gap 4 mặc định: cần thảo luận thêm việc làm on-demand endpoint riêng hay field trong response chính (chưa chốt, user để "cần thảo luận thêm" ở câu hỏi cuối nhưng chọn giữ default roadmap).
2. **Gap 2** (styleSuggestions, additive, tái dùng quote-align mechanism).
3. **Gap 1** (structural feedback, additive nhưng nặng nhất — cần eval quote-alignment riêng cho sentence-level trước khi bật production).
4. **Gap 5** (subCriteria breaking change — làm riêng sau khi audit dữ liệu đã persist).

## Unresolved questions

- Gap 4 (full-essay rewrite): on-demand endpoint riêng hay field trong response chính? Ảnh hưởng token cost mỗi lần grading. Chưa chốt approach, chỉ chốt thứ tự roadmap.
- Gap 1: cần threshold quote-alignment riêng cho sentence-level (có thể thấp hơn 95% do quote ngắn hơn, khó hơn) — chưa định nghĩa.
- Gap 5: chưa audit xem MongoDB đã có bản ghi `subCriteria` dạng number chưa (đợt enrich 260701 mới ship, có thể traffic còn ít) — cần check trước khi quyết có cần backward-read logic hay không.
- Prompt/token budget: `GRADING_MAX_COMPLETION_TOKENS = 8000` hiện tại — chưa đo lại cho Gap 1 (nhiều unit × nhiều criteria × rewrite riêng) có vượt ngưỡng không.

## Next steps

Dừng ở brainstorm theo yêu cầu user. Khi tiếp tục: `/ck:plan` cho Gap 3+4 trước (đầu roadmap).
