---
phase: 1
title: "Phase 1: Foundation Content (4 posts)"
status: pending
priority: P1
effort: "2d"
dependencies: []
---

# Phase 1: Foundation Content (4 posts)

## Overview

Produce 4 high-traffic foundation posts covering the three critical content gap clusters: real-test compilation (sample essay + product demo), Task 1 how-to, and study roadmap. These drive the most organic traffic and have the clearest WriteBuddy product hooks.

## Related Code Files

- Create: `apps/blog/src/content/posts/tong-hop-de-thi-ielts-writing-task-2-that-2026.mdx`
- Create: `apps/blog/src/content/posts/bai-mau-ielts-writing-task-2-band-7-chu-de-education.mdx`
- Create: `apps/blog/src/content/posts/huong-dan-viet-ielts-writing-task-1-tu-a-z.mdx`
- Create: `apps/blog/src/content/posts/lo-trinh-tu-hoc-ielts-writing-tu-band-5-len-6-5.mdx`

## Post Specs

### Post 1 — Real Test Compilation
- **File:** `tong-hop-de-thi-ielts-writing-task-2-that-2026.mdx`
- **Title:** Tổng Hợp Đề Thi IELTS Writing Task 2 Thật 2026 (Cập Nhật Hàng Tháng)
- **Keyword:** `đề thi IELTS writing task 2 2026`
- **Secondary:** `đề thi thật IELTS writing`, `tổng hợp đề IELTS 2026`
- **Type:** Monthly real-test compilation
- **Structure:** Intro (why real tests matter) → Tháng 1-6 đề thật compiled list (with topic categories) → Cách luyện tập hiệu quả → CTA: "Luyện ngay với đề này trên WriteBuddy"
- **Tags:** `["IELTS Writing", "Đề thi thật", "Task 2", "2026"]`
- **Word count:** 1000–1200

### Post 2 — Sample Essay + AI Demo
- **File:** `bai-mau-ielts-writing-task-2-band-7-chu-de-education.mdx`
- **Title:** 5 Bài Mẫu IELTS Writing Task 2 Band 7 Chủ Đề Education (Kèm Phân Tích AI)
- **Keyword:** `bài mẫu IELTS writing task 2 band 7`
- **Secondary:** `mẫu bài IELTS writing education`, `band 7 IELTS writing`
- **Type:** Sample essays + simulated WriteBuddy AI feedback breakdown
- **Structure:** Why band 7 essays differ from band 5 → 2 full sample essays → AI feedback walkthrough per criterion (TA/CC/LR/GRA) → Key takeaways → CTA: "Nộp bài của bạn để nhận phân tích tương tự"
- **Tags:** `["IELTS Writing", "Bài mẫu", "Band 7", "Task 2", "Education"]`
- **Word count:** 1200–1500

### Post 3 — Task 1 How-To Guide
- **File:** `huong-dan-viet-ielts-writing-task-1-tu-a-z.mdx`
- **Title:** Hướng Dẫn Viết IELTS Writing Task 1 Từ A–Z Cho Người Mới Bắt Đầu
- **Keyword:** `cách viết IELTS writing task 1`
- **Secondary:** `IELTS writing task 1 là gì`, `hướng dẫn task 1 IELTS`
- **Type:** How-to guide
- **Structure:** Task 1 là gì (bar/line/pie/map/process) → Cấu trúc bài chuẩn (intro/overview/details) → 4 lỗi thường gặp → Bài mẫu annotated → CTA: "Viết thử Task 1 và nhận nhận xét AI bằng tiếng Việt"
- **Tags:** `["IELTS Writing", "Task 1", "Hướng dẫn", "Người mới"]`
- **Word count:** 1000–1300

### Post 4 — Study Roadmap
- **File:** `lo-trinh-tu-hoc-ielts-writing-tu-band-5-len-6-5.mdx`
- **Title:** Lộ Trình Tự Học IELTS Writing Từ Band 5.0 Lên 6.5 Trong 3 Tháng
- **Keyword:** `lộ trình học IELTS writing`
- **Secondary:** `tự học IELTS writing`, `IELTS writing band 6.5`, `học IELTS không cần trung tâm`
- **Type:** Study roadmap
- **Structure:** Đánh giá điểm hiện tại → Tháng 1 (nền tảng) / Tháng 2 (luyện tập) / Tháng 3 (hoàn thiện) breakdown → Công cụ cần thiết (WriteBuddy as core feedback loop) → CTA: "Bắt đầu lộ trình ngay hôm nay — thử WriteBuddy miễn phí"
- **Tags:** `["IELTS Writing", "Lộ trình", "Tự học", "Band 6.5"]`
- **Word count:** 1200–1500

## Implementation Steps

1. Read existing post format: `apps/blog/src/content/posts/loi-sai-thuong-gap-ielts-writing-nguoi-viet.mdx` for exact frontmatter + MDX pattern
2. Confirm `CtaBanner` component props/usage (no props needed — just `<CtaBanner />`)
3. Write Post 1 (real-test compilation) — aggregate real topics from public IELTS sources
4. Write Post 2 (sample essays) — write 2 original band 7 essays on Education topic + simulate AI feedback breakdown per the 4 IELTS criteria
5. Write Post 3 (Task 1 guide) — cover all 5 diagram types with intro/overview/details framework
6. Write Post 4 (roadmap) — 3-month weekly breakdown targeting band 5 → 6.5
7. Verify: each post has keyword in title + first 100 words + meta description
8. Verify: each post ends with `<CtaBanner />`
9. Set `publishedAt` dates staggered 1–2 days apart starting 2026-06-10

## Success Criteria

- [ ] 4 MDX files created in `apps/blog/src/content/posts/`
- [ ] Each post: 800–1500 words, Vietnamese, `draft: false`
- [ ] Primary keyword in title, description, and first 100 words of each post
- [ ] `<CtaBanner />` included at end of each post
- [ ] `pnpm run build` passes (no MDX compile errors)

## Risk Assessment

- Sample essay content must be original (not copied from ZIM/Prep) to avoid duplicate content penalty
- Real test questions in Post 1 should be framed as community-sourced to avoid IP issues
- AI feedback simulation in Post 2 should accurately reflect WriteBuddy's 4-criterion output format
