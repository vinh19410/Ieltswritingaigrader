---
title: Issue 214 admin questions submission count implemented
date: 2026-08-17
summary: Admin list submissionCount via page-scoped essays aggregate + questionId canonicalization at write path
---

# Issue 214 admin questions submission count implemented

## What happened
- Vibe pipeline (--ship --beta --advice) cho issue #214: cột số lượt làm bài trên /admin/questions.
- Red-team 2 reviewers phát hiện mitigation gốc viện dẫn write-path normalization không tồn tại (grading.service.ts:82 lưu raw client string) → accepted fix: canonicalize questionId tại insert (valid hex → lowercase toHexString, invalid → drop). Kongming GO cả 2 checkpoint.
- TDD red→green: contracts 111, admin 13, grading 44 narrow; full 1219/1219 pass; root+web typecheck green (sau khi fix 1 TS2322 ở fake $group — rows phải là Record<string, unknown>[] chứ không phải FakeDoc[]).
- Code review 9/10, 0 critical → auto-approve. Commit 3d28a5c trên feat/214-admin-questions-list-submission-count.

## Decision
- Count = #essays với questionId string hex canonical; 1 aggregate/page (max 50), empty page skip, lỗi propagate (không fake 0).
- Index sparse {questionId:1} riêng — compound {userId,questionId,submittedAt} userId-prefix không phục vụ được $match questionId.
- Fake DB tách collection theo tên; essays aggregate so STRING $in (matcher cũ ObjectId-only là trap).
- Locked non-goal giữ nguyên: no backfill essay cũ (hàng non-canonical trước change không đếm).

## Next steps
- /ak:ship beta (PR → develop), review-pr, kongming post-PR gate, merge, watch beta CI.
- Post-deploy verify: beta env count khớp db.essays.countDocuments({questionId: lowercase hex}).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
