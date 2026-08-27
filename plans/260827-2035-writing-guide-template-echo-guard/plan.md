---
title: "writing-guide-template-echo-guard"
description: "Chặn lỗi model echo template JSON trong writing guide Task 2: tách shared constants, trung hòa ví dụ trong system prompt, thêm template_echo validator vào parse path chia sẻ (tự vô hiệu cache echo khi đọc), và backfill các cache đang hỏng."
status: pending
priority: P1
effort: "~10h + backfill chạy nền"
tags: [ai-content-quality, writing-guide, task2]
created: 2026-08-27
---

# writing-guide-template-echo-guard

## Overview

User feedback: guide của câu hỏi `6a16a00148e1713b2ca3780c` (task2, "causes, problems and solutions") tệ hơn đáng kể so với câu hỏi `6a16a00148e1713b2ca37804` (task2, "agree or disagree").

**Kết quả điều tra (đã kiểm chứng trực tiếp code + DB live): HAI BÀI KHÔNG DÙNG KHÁC FRAMEWORK.** Cùng schema version `2026-08-16-v1`, cùng nhánh Task 2 (5 section cố định), cùng model DeepSeek `deepseek-v4-flash`, generated cách nhau 4 phút ngày 2026-08-27.

**Root cause thực sự — template echo:** system prompt Task 2 (`apps/api/src/writing-guide-prompt-builder.ts` → `buildTask2System`) nhúng JSON example với giá trị placeholder đời thường. Guide của bài `...80c` là bản echo gần nguyên văn mẫu đó (placeholder copied character-for-character, kèm chain mẫu `"Noise levels rise sharply..."`). Validator hiện tại chỉ kiểm tra cấu trúc nên echo vẫn pass, được cache và phục vụ người dùng. Model SẼ thường xuyên echo khi đề khó/mở (như two-part causes/problems/solutions).

Chọn phương án (advise-reviewed, go): **A+B kết hợp** — trung hòa ví dụ trong prompt (giảm yếu tố gây echo) + validator `template_echo` đặt trong **shared parse path** (read-time cache gate tự vô hiệu chỉ những cache bị echo, không bump version đại trà), repair instruction cụ thể cho issue code mới.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Output template-echo không bao giờ được validate/persist/cache nữa | P1 |
| 2 | Cache echo hiện hữu tự hồi phục lazy-regen khi đọc, không đốt token regenerate ~700+ câu khỏe mạnh | P1 |
| 3 | Hai câu hỏi trong feedback hiển thị guide topic-specific cụ thể | P1 |
| 4 | Có số liệu prevalence echo thực tế (dry-run) trước mọi quyết định mass-regen/bump version | P2 |

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Phase 1: Extract shared Task 2 template constants](./phase-01-shared-template-constants.md) | Pending || 2 | [Phase 2: Anti-echo prompt + template_echo validator + repair](./phase-02-echo-guard-prompt-and-validator.md) | Pending |
| 3 | [Phase 3: Measure prevalence & backfill](./phase-03-measure-and-backfill.md) | Pending |

## Key Decisions (advise-reviewed)

- **Không bump `GUIDE_SCHEMA_VERSION` lần này**: bump ép regenerate tất cả (~700+ câu) vì lý do "consistency", không phải correctness. Read-gate echo-check chọn lọc chỉ regen cache hỏng. Quyết định bump giữ lại cho user sau khi nhìn thấy con số prevalence từ dry-run (chi phí token = business decision).
- Echo detection = **exact-match đã chuẩn hóa** (trim/collapse whitespace/lowercase/bỏ dấu câu cuối), KHÔNG fuzzy similarity — tránh false positive trên câu instructional tiếng Việt ngắn và tránh phụ thuộc dependency/tuning.
- Ngưỡng: **bất kỳ 1 match chain-string** = echo ngay; **≥ 2 placeholder Việt riêng biệt** = echo. Guide echo thật match hàng chục field nên ngưỡng 2 dư sức bắt mà gần như không FP.
- Phải deploy prompt-fix và validator **cùng lúc**: repair attempt render lại CÙNG system prompt chứa ví dụ — chỉ fix validator thì repair sẽ echo lại và throw.

## Success Criteria

- [ ] Verbatim echo bị phát hiện ở parse layer (test chứng minh) và không bao giờ được persist.
- [ ] Cache đang echo tự đánh dấu stale qua `isCachedWritingGuideCurrent` và lazy-regen ở lần đọc kế, không cần bump version.
- [ ] Hai câu hỏi trong feedback hiển thị guide topic-specific sau regen.
- [ ] Suite test writing-question + `pnpm run typecheck` green.
- [ ] Report prevalence (số cache echo thực tế) lưu `plans/reports/`; chưa có bump version tự động.

## Unresolved Questions

- Token budget cho việc bump version + mass regen sau này (chỉ cân nhắc nếu prevalence thấp nhưng user muốn toàn bộ guide làm lại theo prompt mới): chờ con số từ Phase 3.

<!-- slug: writing-guide-template-echo-guard -->
