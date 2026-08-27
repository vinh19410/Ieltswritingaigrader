---
phase: 3
title: "Measure prevalence & backfill"
status: todo
priority: P2
effort: "2h chạy + theo dõi nền"
dependencies: [phase-02]
---

# Phase 3: Measure prevalence & backfill

## Overview

Sau khi Phase 2 ship lên môi trường phục vụ: đo số lượng cache echo THỰC TẾ bằng dry-run miễn phí, backfill các cache hỏng bằng prewarm apply-mode chạy nền, xác nhận hai câu hỏi trong feedback hồi phục, và ghi metric giám sát.

## Requirements

- Functional: mọi question có cache echo được regenerate content cụ thể theo đề.
- Functional: hai câu hỏi `6a16a00148e1713b2ca3780c` + `...784` hiển thị guide topic-specific.
- Non-functional: dry-run TRƯỚC apply (số liệu quyết định); chỉ một prewarm chạy tại một thời điểm; local CLI từ chối NODE_ENV=production — chạy với `.env` trỏ dev/prod-shaped cluster theo runbook repo.

## Architecture

Phương tiện sẵn có, không code mới:
- Dry-run prewarm dùng chung gate `isFreshGuide` — sau Phase 2, cache echo rơi vào `wouldGenerate` ⇒ con số đó CHÍNH LÀ prevalence echo.
- Prewarm report JSON/MD tự lưu `plans/reports/prewarm-learning-content-<timestamp>.json|.md`.
- Metric nền: `ai_usage_logs` type=`writing_guide` với error chứa `template_echo` — tỷ lệ này sau deploy phản ánh model có còn echo không (repai-thành-công hiển thị là invalid-initial + valid-repair).

## Related Code Files

- Không modify app code (ngoại lệ: lưu báo cáo prevalence vào `plans/reports/`).

## Implementation Steps

1. Dry-run: `pnpm --filter @writebuddy/api prewarm:writing-guide` (không `--apply`) — ghi lại `wouldGenerate` (= prevalence). Lưu kết quả vào `plans/reports/`.
2. Trình bày con số cho user: nếu prevalence nhỏ (vài chục),Proceed `--apply` backfill batch (`--batch-size` an toàn mặc định 1, tăng theo README warning một sweep/lúc).
3. Xác minh hai câu hỏi feedback: regenerate tự nhiên lần đọc kế hoặc gọi công khai endpoint guide; kiểm tra DB sections topic-specific.
4. Theo dõi 24–48h: tỷ lệ `template_echo` trong ai_usage_logs + failed rate prewarm. Nếu model vẫn echo thường xuyên dù prompt đã sửa → quay lại tuning prompt (scope mới, hỏi user).
5. Quyết định bump `GUIDE_SCHEMA_VERSION`: CHỈ khi user muốn refresh toàn bộ guide (~700+ câu, token cost) — default NO.

## Success Criteria

- [ ] Report prevalence tồn tại với con số thật.
- [ ] Backfill hoàn tất: wouldGenerate về ~0 ở dry-run sau apply.
- [ ] Hai câu hỏi feedback xác nhận hiển thị guide cụ thể.
- [ ] Chưa có bump version tự động; quyết định đẩy lại user nếu phát sinh.

## Risk Assessment

- **Concurrent prewarm trùng lịch**: chỉ chạy đúng một sweep; theo README concurrent sweeps race + phí token.
- **Repair-loop throw khiến question fail và stay empty**: never-cache-failure nghĩa request kế retry — chấp nhận được; monitor failed rate, tune prompt nếu >5%.
- **Prevalence quá lớn** (>50%): dừng apply, mang con số cho user chọn bump-version chiến lược thay vì trickle-regen.
