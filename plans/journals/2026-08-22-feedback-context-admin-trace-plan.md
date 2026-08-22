---
title: Feedback context admin trace plan
date: 2026-08-22
summary: "Plan 3 phase: nới Góp ý context (screen + ID bài tập), red-team applied, issue #238 ready to review"
---

# Feedback context admin trace plan

## What happened

Planned enhancement to global Góp ý FAB so admin can trace which screen and which writing task a user was on. Existing context is path/locale/appVersion only; server strips query so `/questions?tab=custom` becomes `/questions`.

Mode: hard + `--github` + `--advice`. HOLD SCOPE.

## Decision

- Extend `feedbackContextSchema` in place. Same POST/GET/collection.
- Optional `screen` enum (8 values) + opaque IDs: questionId, submissionId, fullTestSessionId, task1QuestionId, task2QuestionId.
- Never persist title/prompt/essay/query. Custom stays `questionId="custom"`.
- Ownership inside pure `buildFeedbackContext`: URL wins; store only on owned paths; default-deny leftover `wb_full_test_session` on `/submit` and `/submissions`.
- Red-team: accept null→400, leftover FT, hasGradingResult unify, trailing slash, decode throw, omit >64. Reject server ID ownership, shareToken-in-ID, chip IDOR (`{_id,userId}`), ObjectId regex.

## Next steps

- Human review issue https://github.com/vinh19410/Ieltswritingaigrader/issues/238
- Optional `/ak:plan validate` then `/ak:cook plans/260822-1543-feedback-context-admin-trace/plan.md --advice`
- Cook risk: FAB wiring must not spread `resultQuestionSummary` (contains prompt)

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
