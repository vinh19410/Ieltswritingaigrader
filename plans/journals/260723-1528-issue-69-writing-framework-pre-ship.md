---
type: technical-journal
date: 2026-07-23 15:28
issue: 69
status: done-with-concerns
---

# Issue #69 pre-ship journal

## Context

Issue #69 chốt theo 1A/2A/3A: public sample GET chỉ đọc cache active đã prewarm, Task 1 rewrite dùng published visual còn case custom hoặc thiếu visual phải giữ `unverifiable`, và concurrency dừng ở process-local coalescing thay vì distributed lock. AgentWiki publishing bị skipped vì session này không có CLI/MCP read-only/help an toàn để publish.

## What Happened

Các blocker từ review đã được vá: visual fixture lỗi được thay bằng PNG hợp lệ, semantic gate được mở rộng với matrix 16 case và judge cho idea/support/logic-gap, judge không còn nhận gold expectations và phải dùng model độc lập, baseline fail closed trên provider/parse/schema/non-stop/provenance/config mismatch, rollback legacy cache được sửa, và Task 1 submission/rewrite bind canonical URL cùng SHA-256 bytes; rewrite gửi đúng verified bytes dưới dạng data URL nên cùng-URL mutation và provider TOCTOU không còn được chứng nhận nhầm. Evidence local hiện tại xanh: API `229/229`, web `111/111`, eval `41/41`, grading `117/117`; workspace `typecheck`, `check`, `build` pass; deploy validator và `git diff --check` pass; dry-run eval chạy đủ `16 x 3 = 48` rows với generation `gpt-4o-mini` và judge `gpt-5.4-mini`. Live semantic eval vẫn bị chặn cứng vì thiếu `OPENAI_API_KEY`, nên chưa có bằng chứng semantic thật để gọi là ship-ready.

## Reflection

Điểm khó chịu nhất là gần như toàn bộ gate deterministic đều xanh, nhưng thứ quyết định merge lại nằm ở live semantic proof và nó không thể giả lập. Cảm giác khá mệt: nhìn branch tưởng đã xong, rồi vẫn phải đứng lại vì Phase 4 chưa có bằng chứng chấp nhận cuối cùng. Nếu cố ship lúc này thì là tự lừa mình bằng unit test và dry-run.

## Decisions

Giữ nguyên 1A/2A/3A, không nới gate, không đổi public contract, và không diễn giải dry-run thành semantic pass. Quyết định này giữ branch đúng với plan: review blockers đã được dọn, nhưng item vẫn **không merge-ready và không ship-ready** cho tới khi có live eval với key hợp lệ hoặc waiver rõ ràng.

## Next Steps

Cần provision `OPENAI_API_KEY`, chạy baseline từ commit `develop` hiện hành, rồi chạy candidate live eval với `repeat=3` trên cùng model/config và gate trên artifact đó. Chỉ sau khi live pass mới tính tới merge, beta smoke, và cleanup rollback image.

## Unresolved Questions

- Ai cung cấp hoặc phê duyệt `OPENAI_API_KEY`, hay ai chấp nhận waiver để bỏ live gate?

Status: DONE_WITH_CONCERNS
Summary: Local gates đã xanh và review blockers đã được sửa, nhưng live semantic eval vẫn bị chặn bởi thiếu `OPENAI_API_KEY`.
Concerns: Chưa merge-ready, chưa ship-ready; Phase 4 vẫn thiếu bằng chứng semantic cuối cùng.
