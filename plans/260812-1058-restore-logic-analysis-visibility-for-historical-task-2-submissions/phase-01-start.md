---
title: "Phase 1: Diagnose — confirm root cause & lock scope"
status: todo
priority: P1
effort: "30m"
---

# Phase 1: Diagnose — confirm root cause & lock scope

## Overview

Xác nhận hypothesis "historical Task 2 submissions trước `06c62a4d` deploy không có `logicAnalysis` trong Mongo" TRƯỚC khi động vào code. Nếu hypothesis sập, dừng và replan; không viết code fix.

## Requirements

- [ ] Truy cập được dev Mongo (docker compose up mongodb -d) hoặc prod read-replica an toàn
- [ ] Có ít nhất 1 submissionId Task 2 user báo bug (từ user hoặc pick 1 doc pre-deploy để proxy)
- [ ] Dev server + web chạy được (`pnpm run dev`) để manual verify

## Implementation Steps

1. **Probe 1 — Mongo census (quyết định nhất):**
   ```javascript
   db.grading_results.aggregate([
     { $match: { task: 'task2' } },
     { $group: {
         _id: {
           hasLogic: { $gt: [{ $size: { $ifNull: ['$logicAnalysis', []] } }, 0] },
           preFeature: { $lt: ['$gradedAt', ISODate('2026-08-04')] }
         },
         count: { $sum: 1 }
     }}
   ])
   ```
   **Expect:** mọi doc thiếu logic đều có `preFeature: true`. Bất kỳ doc `preFeature: false, hasLogic: false` nào là red flag — hypothesis sập.

2. **Probe 2 — Exact submission user báo:**
   ```javascript
   db.grading_results.findOne(
     { essayId: ObjectId('<submissionId>') },
     { logicAnalysis: 1, task: 1, gradedAt: 1 }
   )
   ```
   Nếu `task !== 'task2'` → not-a-bug (logicAnalysis là Task 2-only); đóng issue.
   Nếu `task === 'task2'` && thiếu/rỗng `logicAnalysis` && `gradedAt < 2026-08-04` → confirm hypothesis.

3. **Probe 3 — API pass-through sanity:**
   ```bash
   # User surface (need auth token)
   curl -H "Authorization: Bearer $TOKEN" \
     http://localhost:9001/submissions/<id> | jq '.gradingResult | {task: .taskResponse.band, logicAnalysis: .logicAnalysis}'
   # Admin surface
   curl -H "Authorization: Bearer $ADMIN_TOKEN" \
     http://localhost:9001/admin/users/<userId>/submissions/<id> | jq '.gradingResult | {logicAnalysis: .logicAnalysis}'
   ```
   **Expect:** cả 2 endpoint trả về cùng shape (thiếu key hoặc empty array). Nếu Mongo có mà API không → hypothesis sai.

4. **Probe 4 — Fresh regression check:** submit 1 bài Task 2 mới trên dev qua UI, mở `/submissions/:id`, xác nhận section 3-cột logic-chain vẫn hiển thị đúng như PR #175. Chốt không có regression từ redesign.

5. **Snapshot findings vào report:** `plans/reports/diagnose-260812-1058-logic-analysis-visibility.md` — 4 probe kết quả + hypothesis verdict + go/no-go Phase 2.

6. **Advice checkpoint:** spawn kongming (`--advice`) với findings + hypothesis verdict, xin go/no-go cho Phase 2. Nếu hypothesis sập, kongming đề xuất hướng điều tra tiếp; replan.

## Todo

- [ ] Probe 1 chạy + snapshot output
- [ ] Probe 2 chạy trên submissionId user báo (hoặc proxy pre-deploy doc)
- [ ] Probe 3 chạy cả 2 endpoint
- [ ] Probe 4 submit bài mới verify no regression
- [ ] Report diagnosis viết vào `plans/reports/diagnose-260812-1058-logic-analysis-visibility.md`
- [ ] Kongming advice checkpoint + go/no-go Phase 2 ghi vào report

## Success Criteria

- [ ] Report kết luận rõ ràng: hypothesis CONFIRMED hoặc REJECTED
- [ ] Nếu CONFIRMED: có ít nhất 1 concrete submissionId dùng cho Phase 3 manual acceptance test
- [ ] Nếu REJECTED: có concrete evidence (submissionId post-deploy thiếu data, hoặc mismatch API vs Mongo) → plan status set BLOCKED, escalate replan
- [ ] Kongming go/no-go được ghi lại

## Rollback

Read-only phase — không có state change. Rollback = xóa file report.
