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
- Non-functional: dry-run TRƯỚC apply (số liệu quyết định); chỉ một prewarm chạy tại một thời điểm; backfill chạy ngoài giờ cao điểm.
- **Safety guard (red-team — bắt buộc có code mới):** `prewarm:writing-guide` HIỆN KHÔNG có guard NODE_ENV=production (guard chỉ tồn tại ở `learning-content-prewarm.service.ts:72-74`). Port `assertLocalOnlyRun` vào `prewarm-writing-guide.command.ts` trước khi chạy bất kỳ dry-run/apply nào — guard phải từ chối chạy khi `NODE_ENV=production`.

## Architecture

Phương tiện có sẵn, ba điểm phải tự làm (red-team đính chính):

- **Baseline TRƯỚC deploy:** `wouldGenerate` của dry-run đếm MỌI cache fail `isFreshGuide` (thiếu cache, lệch version, parse fail, echo — `writing-guide.service.ts:195-204`), KHÔNG phải prevalence echo. Prevalence echo = `wouldGenerate` sau deploy − `wouldGenerate` baseline trước deploy (dry-run baseline chạy trên code hiện hành trước khi merge Phase 2).
- **Report là stdout-only:** `prewarm:writing-guide` chỉ `console.log` JSON (`prewarm-writing-guide.command.ts:47-53`), không tự ghi file — cơ chế ghi report thuộc lệnh `prewarm:learning-content`. Lưu kết quả bằng pipe: `... | tee plans/reports/prevalence-echo-<timestamp>.json`.
- **Cascade chi phí essay:** guide regen đổi `sampleSourceHash` (digest `writingGuide` — `sample-source-identity.ts:40`) → essay cache của cùng question stale âm thầm (`sample-essay-framework.service.ts:381`) → lần đọc essay kế tốn thêm 1 generation. Tổng token backfill thực tế ≈ 2× con số guide; theo dõi cả essay `wouldGenerate` sau backfill.
- **DB wiring (advisory):** baseline dry-run và dry-run sau deploy phải trỏ CÙNG cluster mà app deployed đọc — verify `MONGODB_URI` trước khi tin con số delta. Delta là lower bound: chạy dry-run NGAY sau deploy để thu hẹp cửa sổ lazy-regen tự động. Hai câu hỏi feedback không tự hồi phục nếu không ai đọc — verify bằng cách gọi trực tiếp endpoint guide hoặc targeted regen 2 ID đó, không đợi traffic.
- Metric nền: `ai_usage_logs` type=`writing_guide` với error chứa `template_echo` — tỷ lệ này sau deploy phản ánh model có còn echo không (repair-thành-công hiển thị là invalid-initial + valid-repair).

## Related Code Files

- Modify: `apps/api/src/commands/prewarm-writing-guide.command.ts` (thêm guard NODE_ENV=production — safety guard duy nhất của Phase 3)
- Lưu báo cáo prevalence vào `plans/reports/` (bằng pipe stdout, không cần code ghi file)

## Implementation Steps

1. Thêm guard NODE_ENV=production vào `prewarm-writing-guide.command.ts` + test nhỏ.
2. Baseline dry-run TRƯỚC merge Phase 2 (code hiện hành): `pnpm --filter @writebuddy/api prewarm:writing-guide | tee plans/reports/prevalence-echo-baseline-<timestamp>.json` — đây là mốc `wouldGenerate` trước.
3. Sau khi Phase 2 deploy lên môi trường phục vụ: dry-run lại (tee cùng kiểu) — prevalence echo = sau − trước. Trình bày cả ba con số cho user.
4. Nếu prevalence nhỏ (vài chục), chạy `--apply` backfill batch ngoài giờ cao điểm (batch-size an toàn mặc định 1; tăng theo README warning, một sweep/lúc). Lưu ý double-spend: CLI và API server là 2 process, in-flight dedupe không thấy nhau — user request đọc đúng question đang sweep có thể generate trùng (bounded, chấp nhận được).
5. Xác minh hai câu hỏi feedback: regenerate tự nhiên lần đọc kế hoặc gọi công khai endpoint guide; kiểm tra DB sections topic-specific.
6. Theo dõi 24–48h: tỷ lệ `template_echo` trong ai_usage_logs + failed rate prewarm. Nếu model vẫn echo thường xuyên dù prompt đã sửa → quay lại tuning prompt (scope mới, hỏi user).
7. Quyết định bump `GUIDE_SCHEMA_VERSION`: CHỈ khi user muốn refresh toàn bộ guide (~700+ câu, token cost) — default NO.

## Success Criteria

- [ ] Guard NODE_ENV=production có trên `prewarm:writing-guide`.
- [ ] Report prevalence tồn tại với baseline (trước) + sau deploy + delta = prevalence echo.
- [ ] Backfill hoàn tất: wouldGenerate sau apply xấp xỉ baseline (chênh lệch chỉ do cache mới phát sinh).
- [ ] Hai câu hỏi feedback xác nhận hiển thị guide cụ thể.
- [ ] Chưa có bump version tự động; quyết định đẩy lại user nếu phát sinh.

## Risk Assessment

- **Concurrent prewarm trùng lịch**: chỉ chạy đúng một sweep; theo README concurrent sweeps race + phí token.
- **Repair-loop throw khiến question fail và stay empty**: never-cache-failure nghĩa request kế retry — chấp nhận được; monitor failed rate, tune prompt nếu >5%.
- **Token amplification trên public endpoint**: guide endpoint không auth; mỗi lần đọc cache echo trong window chưa backfill là 1-2 DeepSeek call (max 12000 tokens). Backfill sớm + off-peak giảm cửa sổ này; không có per-question breaker trong scope — nếu failed rate >5% kéo dài, dừng và escalation prompt tuning.
- **Essay cascade**: guide regen làm stale essay cache cùng question — chi phí ẩn ≈ 2×; ghi nhận trong report, không phải lỗi.
- **Prevalence quá lớn** (>50%): dừng apply, mang con số cho user chọn bump-version chiến lược thay vì trickle-regen.
