---
title: "Grading rewrite wait UX"
description: "Cải thiện trải nghiệm chờ 20-30s cho API grading & rewrite bằng overlay tiến trình + skeleton, progress panel cho rewrite loading, song song hoá full-test, và telemetry baseline để quyết định đầu tư streaming về sau."
status: pending
priority: P1
effort: "1-2 ngày"
tags: [ux, performance, grading, rewrite, telemetry]
created: 2026-08-24
blockedBy: []
blocks: []
---

# Grading rewrite wait UX

## Overview

API grading (~20-30s, OpenAI đồng bộ) và rewrite (~20-30s, DeepSeek 90s budget) đang khiến client hiển thị spinner tĩnh + overlay chặn toàn màn hình với thông điệp cảnh báo. Chưa có dữ liệu drop-off; đây là cải thiện chủ động. Kế hoạch tập trung vào (a) sửa cảm nhận chờ ở client, (b) giấu/giảm thời gian thật với thay đổi backend nhỏ, (c) thêm baseline telemetry để quyết định có đầu tư streaming/SSE về sau. Không tái cấu trúc streaming, không thêm job queue.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Bỏ overlay chặn mù; hiển thị progress giai đoạn + skeleton + kỳ vọng thời gian rõ | P1 |
| 2 | Rewrite loading state có progress + phase message (thay text tĩnh "Đang tạo bài viết cải thiện...") | P2 |
| 3 | Full-test giảm ≥40% thời gian thật bằng `Promise.all` | P1 |
| 4 | Thu thập baseline p50/p90 + leave-event để quyết định đầu tư streaming | P1 |
| 5 | Tùy chọn: trim JSON output nếu completion tokens >6k | P2 |

## Non-goals

- Không làm streaming/SSE (hoãn tới khi có data drop-off > 10-15%)
- Không tách grading thành nhiều lần gọi LLM
- Không thêm job queue / polling / notification
- Không auto-retry ở client
- Không optimistic UI cho band scores

## Phases

| # | Phase | Priority | Depends | Status |
|---|-------|----------|---------|--------|
| 1 | [Grading in-progress overlay UX](./phase-01-start.md) | P1 | — | Pending |
| 2 | [Rewrite loading UX (re-scoped)](./phase-02-prefetch-rewrite-after-grading.md) | P2 | 1 | Pending |
| 3 | [Parallelize full test grading](./phase-03-parallelize-full-test-grading.md) | P1 | 5 (server-log) | Pending |
| 4 | [Grading token trim (conditional)](./phase-04-grading-token-trim-conditional.md) | P2 | 5 | Pending |
| 5 | [Wait telemetry baseline](./phase-05-wait-telemetry-baseline.md) | P1 | — | Pending |

**Thứ tự thực thi khuyến nghị** (sau kongming review): Phase 5 server-log → Phase 3 (có baseline sequential để so) → Phase 1 → Phase 5 client + Phase 2 (dùng hook từ Phase 1) → sau 14 ngày data → quyết Phase 4.

## Success Criteria

- [ ] Overlay hiện progress giai đoạn + skeleton kết quả; không còn `backdrop-blur` phủ trắng
- [ ] Thông điệp mới không chứa "Vui lòng không tắt màn hình"; nêu ước lượng "~30 giây"
- [ ] Rewrite loading state hiển thị progress + phase message thay text tĩnh
- [ ] Full-test p50 giảm ≥40% (so baseline sequential đã log từ Phase 5)
- [ ] Có bảng số liệu client-side p50/p90 grading + tỉ lệ leave-during-grading sau 2 tuần
- [ ] Không tăng error rate grading/rewrite (log `validationOutcome`)

## Risk Assessment

- **Progress giả lập lộ khi vượt p90** — mitigate: fallback message sau 45s ("Bài dài hơn bình thường…").
- **`Promise.all` full-test — quota release fork**: dùng `releaseSlots(userId, 1, dateKey)` (đơn slot) thay `releaseReservedQuota` (release 2 slot); giữ empty-content shortcut; giữ hành vi throw khi task1 fail. Chi tiết ở Phase 3.
- **Assumption có thể vỡ**: nếu telemetry cho thấy drop-off > 10-15% → replan sang streaming (không phải chỉnh sửa nhỏ).
- **Assumption có thể vỡ**: đủ traffic 2 tuần để đo p50/p90 ý nghĩa. Nếu < 100 grading/tuần → mở rộng cửa sổ trước khi quyết Phase 4.

<!-- slug: grading-rewrite-wait-ux -->
