---
title: Ship 197 stricter TR/TA grading
date: 2026-08-16
summary: "Ship beta issue #197 (branch feat/197-stricter-tr-ta-grading, commit 81ba45bd) qua vibe pipeline: Task1 taxonomy 17→23 codes (+6 TA), Task2 TR 8 codes + enforcement TR-only, cap-table evidence-keyed + descriptor canonical ielts.org; 836/836 tests, typecheck 5/5, review APPROVE; A/B live outstanding cho operator."
---

# Ship 197 stricter TR/TA grading

## What happened
- Issue #197 ship qua vibe pipeline (`--ship --beta --advice`), branch `feat/197-stricter-tr-ta-grading`, commit `81ba45bd`, plan `260815-2012-cham-gat-hon-tr-ta-bat-nhieu-loi-hon-task1-task2` completed.
- Taxonomy: Task 1 17→23 codes (+6 TA). Task 2 TR 8 codes, `OTHER_TR` escape hatch để không bóp lỗi free-text vào sai mã.
- Contracts enforcement TR-only: `TASK2_TR_ERROR_TYPES`; `taskResponse` errorType bắt buộc trên write path. Final-attempt degrade strip (mirror sanitizer precedent) + usage-error log.
- Descriptor canonical: fetch PDF ielts.org May-2023 → quyết nguồn, khớp bảng researcher. 2 anchor trong plan dùng wording biến thể cũ được sửa (`WEAK_OVERVIEW`, `UNDERDEVELOPED_IDEA`); 3 anchor cũ realign. Cap-table evidence-keyed + boundary 6/7 + error-count linking. Norm + two-way gate thay "up to 10" (2 chỗ). TA/TR sweeps. Prompt +19% chars — giá trả cho strictness có evidence.
- Phase 4 eval: 12 planted-flaw fixtures, `taskResponseMae` gate, shadow-enforcement-check (replay production path — eval không được bypass enforcement), detection metric FP-guard band ≥7 (fix sau code-review Medium), wire vào `score:grading-eval`.
- Quy trình + verify: red-team re-run trước cook bắt 4 findings (1 Critical shape-split) → amend plan; kongming GO ở 3 checkpoint (2 post-plan-gates, 1 post-implementation); tester PASS; code-reviewer APPROVE (0 Critical/High; 1 Medium + 5 Low đã fix); 836/836 tests; typecheck 5/5; rewrite snapshot unchanged.

## Decision
- Fixture shape tách đôi sau red-team Critical: baseline (run-input) tách khỏi mirror (expectations + provenance). Không tách thì fixture tự cầm chính data nó verify — detection metric tự pass giả.
- A/B live là operator checklist outstanding, KHÔNG block land: pre-decided trong plan risk table + kongming counsel — phần unit-verifiable land được ngay, A/B cần OPENAI key. Điều dễ tự lừa nhất lúc ship là đánh dấu metric pass vì "chắc pass" — không; chưa đo là chưa pass, report ghi outstanding.
- Before-run vẫn làm được post-land qua `stamp --source-worktree` — quyết định land không cắt đường chạy A/B sau.

## Next steps
- Operator: chạy A/B (cần OPENAI key) → nếu pass, re-stamp baseline → bật gate.
- Post-merge monitor 24h `ai_usage_log`: rejection >5-10%, degrade strip hits, `finish_reason=length`.
- Plan `260723-1201` (writing-framework baseline) phải re-stamp sau khi plan này land (quan hệ `blocks`).

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
