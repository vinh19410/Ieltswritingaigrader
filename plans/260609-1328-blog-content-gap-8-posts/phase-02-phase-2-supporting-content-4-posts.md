---
phase: 2
title: "Phase 2: Supporting Content (4 posts)"
status: pending
priority: P1
effort: "2d"
dependencies: []
---

# Phase 2: Supporting Content (4 posts)

## Overview

Produce 4 supporting posts covering vocabulary, question types, band descriptors, and the AI tool comparison. The comparison post (Post 8) is the highest-conversion post — it captures bottom-of-funnel "which tool should I use" intent and should be prioritized within this phase.

## Related Code Files

- Create: `apps/blog/src/content/posts/150-tu-vung-ielts-writing-chu-de-moi-truong.mdx`
- Create: `apps/blog/src/content/posts/4-dang-cau-hoi-ielts-writing-task-2.mdx`
- Create: `apps/blog/src/content/posts/diem-ielts-writing-band-5-6-7-khac-nhau-nhu-the-nao.mdx`
- Create: `apps/blog/src/content/posts/cham-diem-ielts-writing-bang-ai-so-sanh-writebuddy-writing9.mdx`

## Post Specs

### Post 5 — Vocabulary List
- **File:** `150-tu-vung-ielts-writing-chu-de-moi-truong.mdx`
- **Title:** 150 Từ Vựng IELTS Writing Chủ Đề Môi Trường (Band 6.5–7.5)
- **Keyword:** `từ vựng IELTS writing chủ đề môi trường`
- **Secondary:** `vocab IELTS environment`, `từ vựng IELTS band 7`
- **Type:** Vocabulary reference list
- **Structure:** Tại sao từ vựng chủ đề quan trọng → 5 nhóm từ (pollution, climate, biodiversity, solutions, policy) × 30 từ each with definition + example sentence → Cách dùng đúng band → CTA: "Dùng những từ này trong bài viết — WriteBuddy sẽ đánh giá Lexical Resource của bạn"
- **Tags:** `["IELTS Writing", "Từ vựng", "Môi trường", "Band 7"]`
- **Word count:** 1000–1300

### Post 6 — Question Types Guide
- **File:** `4-dang-cau-hoi-ielts-writing-task-2.mdx`
- **Title:** 4 Dạng Câu Hỏi IELTS Writing Task 2: Cách Nhận Biết Và Cách Viết Đúng
- **Keyword:** `dạng câu hỏi IELTS writing task 2`
- **Secondary:** `agree disagree IELTS`, `discuss both views IELTS`, `problem solution IELTS`
- **Type:** Question-type explainer
- **Structure:** Tại sao nhận đúng dạng đề quan trọng → Dạng 1: Opinion (Agree/Disagree) → Dạng 2: Discussion (Discuss both views) → Dạng 3: Problem-Solution → Dạng 4: Two-part question → Bảng tóm tắt → CTA: "Paste bài của bạn — AI sẽ kiểm tra bạn có trả lời đúng dạng đề không"
- **Tags:** `["IELTS Writing", "Task 2", "Dạng đề", "Cấu trúc"]`
- **Word count:** 1000–1200

### Post 7 — Band Descriptor Explainer
- **File:** `diem-ielts-writing-band-5-6-7-khac-nhau-nhu-the-nao.mdx`
- **Title:** Điểm IELTS Writing Band 5, 6, 7 Khác Nhau Như Thế Nào? (Ví Dụ Thực Tế)
- **Keyword:** `band score IELTS writing`
- **Secondary:** `band 5 IELTS writing là gì`, `cải thiện điểm IELTS writing`, `từ band 5 lên band 6`
- **Type:** Band descriptor explainer with examples
- **Structure:** Cách tính điểm IELTS Writing (4 criteria × 25%) → Band 5 vs Band 6 vs Band 7: so sánh cụ thể theo từng tiêu chí với ví dụ câu/đoạn văn → Lộ trình cải thiện từ band 5 lên 6, từ 6 lên 7 → CTA: "Kiểm tra bài viết của bạn thuộc band mấy ngay bây giờ"
- **Tags:** `["IELTS Writing", "Band Score", "Cách chấm điểm", "Cải thiện"]`
- **Word count:** 1000–1300

### Post 8 — AI Tool Comparison (Highest Priority in Phase)
- **File:** `cham-diem-ielts-writing-bang-ai-so-sanh-writebuddy-writing9.mdx`
- **Title:** Chấm Điểm IELTS Writing Bằng AI: So Sánh WriteBuddy, Writing9 Và Các Tool Khác
- **Keyword:** `AI chấm bài IELTS writing`
- **Secondary:** `cham diem IELTS writing online`, `web cham IELTS writing`, `writing9 tiếng Việt`
- **Type:** Comparison / own-brand review
- **Structure:** Tại sao cần AI chấm bài → Tiêu chí so sánh (ngôn ngữ feedback, giá, Task coverage, độ chính xác) → Bảng so sánh WriteBuddy vs Writing9 vs IELTSWriting.ai → Ai nên dùng gì → WriteBuddy là lựa chọn tốt nhất cho người Việt → CTA: "Thử WriteBuddy miễn phí — 3 lần chấm mỗi ngày không cần thẻ tín dụng"
- **Comparison table columns:** Ngôn ngữ feedback | Giá/tháng | Task 1 | Task 2 | Phản hồi tiếng Việt | Thử miễn phí
- **Tags:** `["IELTS Writing", "AI Tool", "So sánh", "WriteBuddy"]`
- **Word count:** 1000–1300
- **Note:** This post IS the product pitch — be factually accurate about competitors, never misleading

## Implementation Steps

1. Write Post 8 first (comparison) — highest conversion value, product knowledge only needed
2. Write Post 5 (vocabulary) — compile 150 words across 5 environment sub-topics
3. Write Post 6 (question types) — 4 question type templates with keyword list per type
4. Write Post 7 (band descriptors) — use real IELTS band descriptor language (public domain), add Vietnamese explanations
5. Verify all comparison claims in Post 8 are accurate (check Writing9 pricing at writing9.com)
6. Verify: each post has keyword in title + first 100 words + meta description
7. Verify: each post ends with `<CtaBanner />`
8. Set `publishedAt` dates staggered after Phase 1 posts (2026-06-14 onwards)

## Success Criteria

- [ ] 4 MDX files created in `apps/blog/src/content/posts/`
- [ ] Each post: 800–1500 words, Vietnamese, `draft: false`
- [ ] Primary keyword in title, description, and first 100 words
- [ ] `<CtaBanner />` included at end of each post
- [ ] Post 8 comparison table is factually accurate
- [ ] `pnpm run build` passes (no MDX compile errors)

## Risk Assessment

- Post 8 must not make false claims about competitors — verify pricing/features before publishing
- Vocabulary list must have correct example sentences (no grammar errors in English examples)
- Band descriptor language: paraphrase official IELTS band descriptors, don't reproduce verbatim (copyright)
