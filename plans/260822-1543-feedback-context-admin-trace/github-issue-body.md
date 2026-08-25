## Tóm tắt

Popup **Góp ý** hiện chỉ lưu `path` + `locale` + `appVersion` (`packages/contracts/src/feedback-contracts.ts`, FAB `apps/web/src/app/components/global-feedback-fab.tsx`). Server cắt query/hash nên `/questions?tab=custom` thành `/questions`. Admin inbox không biết **màn hình nào** và **bài tập nào**.

Kế hoạch: nới `feedbackContextSchema` tại chỗ (cùng `POST /feedback`, `GET /admin/feedback`, collection `feedback`). Field mới **optional**: `screen` enum + ID mờ (`questionId`, `submissionId`, `fullTestSessionId`, `task1QuestionId`, `task2QuestionId`). Không persist essay/prompt/title/query.

**Branch:** `develop`

## Plan

- [plan.md](plans/260822-1543-feedback-context-admin-trace/plan.md)
- [Phase 1 — contracts + API persist](plans/260822-1543-feedback-context-admin-trace/phase-01-start.md)
- [Phase 2 — collector + FAB](plans/260822-1543-feedback-context-admin-trace/phase-02-client-context-collector-and-fab.md)
- [Phase 3 — inbox chips](plans/260822-1543-feedback-context-admin-trace/phase-03-admin-inbox-chips.md)

Brainstorm report: None found (nâng cấp FAB đã ship issue #50 / PR #51 / v0.0.22).

Open questions: None.

## Luồng

```mermaid
flowchart LR
  FAB["GlobalFeedbackFab"] --> Helper["buildFeedbackContext"]
  Helper --> POST["POST /feedback"]
  POST --> Zod["createFeedbackRequestSchema"]
  Zod --> Norm["normalizeContext allowlist"]
  Norm --> Mongo["feedback.context"]
  Mongo --> Inbox["Admin inbox chips"]
```

Hôm nay: pathname-only. Sau ship: `screen` + ID theo ownership matrix (URL thắng; store chỉ khi path sở hữu).

## Acceptance

- [ ] ID schema `.nullish()` — không dùng `.optional()` đơn. `questionId: null` parse được, không 400 cả POST.
- [ ] `opaqueId` bỏ `null` / non-string / `""` / `>64`. Object trả về **không** có value `null`.
- [ ] API vẫn reject id 65 ký tự. FAB không 400 vì helper omit.
- [ ] Default-deny: `/submit/*` và `/submissions` (list + detail) không gắn leftover `ft/t1/t2` (`wb_full_test_session`).
- [ ] `hasGradingResult: boolean` trên helper. `/results` + `true` + thiếu `gradingSubmissionId` vẫn gửi `questionId`.
- [ ] `normalizePathname` + `safeDecode` try/catch. Helper không import `parseQuestionsSearch`.
- [ ] Inbox giữ 6 cột; chip trong ô Context; `s:` link `/admin/users/$userId/submissions/$submissionId` khi có `submissionId`.
- [ ] Tracking/profile/leaderboard/plans/checkout không dính bài cũ.
- [ ] Không essay/prompt/title/query/hash trong `context` đã persist.
- [ ] `docs/system-architecture.md` một câu cập nhật allowlist; không changelog.

## Red-team

Đã chạy 3 lens. 7 accept (null 400, leftover full-test, signature, trailing slash, decode throw, omit >64, no helper import). 5 reject (server ownership IDs, shareToken-in-ID, chip IDOR — `getSubmissionForUser` query `{_id, userId}`, ObjectId regex, GET Zod/XSS).

Báo cáo: `plans/260822-1543-feedback-context-admin-trace/reports/`.

## Cook

`/ak:cook plans/260822-1543-feedback-context-admin-trace/plan.md --advice`

Label: `ready to review`
