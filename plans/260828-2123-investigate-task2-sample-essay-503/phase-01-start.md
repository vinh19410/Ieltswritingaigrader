---
title: "Phase 1: Baseline triage & deployed-version verification"
status: done
priority: P1
effort: "~1h"
dependencies: []
---

# Phase 1: Baseline triage & deployed-version verification

## Overview

Chốt lại hiện trạng đã reproduce trong phiên planning vào một baseline có thể đối chiếu, và xác nhận phiên code nào đang chạy trên production VPS — điều kiện tiên quyết để quy lỗi về commit/validator đúng.

## Requirements

- Không cần sửa code. Toàn bộ bước là đọc/log/query chỉ đọc.
- Mọi output nhạy cảm (connection string, API key) phải redact trước khi ghi vào report.

## Related Code Files

- Read: `apps/api/src/writing-questions/writing-questions.controller.ts` (86-100)
- Read: `apps/api/src/writing-questions/sample-essay.service.ts`
- Read: `apps/api/src/writing-questions/sample-essay-framework.service.ts`
- Read: `docs/deployment-guide.md` (phần rollback model/host + VPS runbook)

## Implementation Steps

1. Chạy lại ma trận reproduce trên `https://api.writebuddy.io.vn` (health, 2× task2 essay, 1× task1 essay, guide, collocations) ngay trước khi điều tra để có timestamp đồng hồ chung; lưu output thô vào `plans/reports/`.
2. Trên VPS (operator SSH): xác định container/image đang chạy — `docker ps`, `docker inspect` image tag / git SHA nếu image có baked; đối chiếu với `git log` develop: `db4da57` (echo gate) và `d90ba43` (task2 templates) đã deploy chưa, restart lúc nào.
3. Thu log stdout VPS quanh thời điểm user báo lỗi và quanh các curl reproduce: `docker logs <api-container> 2>&1 | grep '\[sample-essay\]'` — lưu các dòng lỗi (message một dòng hiện tại).
4. Kiểm tra uptime pattern: service có vừa được deploy/restart gần đúng thời điểm lỗi bắt đầu không (uptime ~5h lúc 14:19 UTC 28/08).

## Todo

- [ ] Ma trận reproduce chạy lại + lưu `plans/reports/repro-baseline-<timestamp>.md`
- [ ] Xác nhận deployed version/commit trên VPS + thời điểm restart
- [ ] Trích dòng `[sample-essay]` từ VPS stdout quanh thời điểm lỗi
- [ ] Ghi chú kết luận phase vào file này (deployed version = ?, log thu được = ?)

## Success Criteria

- [ ] Biết chính xác production đang chạy commit/image nào.
- [ ] Có ít nhất một dòng log lỗi thật từ server (dù chỉ là message một dòng).

## Risk Assessment

- Không có quyền SSH VPS trong session → dừng ở bước có thể làm local, ghi `BLOCKED` phần VPS và chuyển sang phase 2 (local repro + `ai_usage_logs` thay thế phần lớn giá trị chẩn đoán).
