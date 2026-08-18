## Branch

`develop`

## Summary

Admin `/admin/questions` list shows how many submitted attempts each question has. One count = one `essays` document with matching `questionId`. Opening a question does not count. Custom / missing `questionId` does not count. Failed grading still counts because the essay row is inserted on submit.

## Plan

- [plan.md](plans/260817-0844-admin-questions-list-submission-count/plan.md)
- [phase-01](plans/260817-0844-admin-questions-list-submission-count/phase-01-start.md) — contract, sparse index, page-scoped aggregate
- [phase-02](plans/260817-0844-admin-questions-list-submission-count/phase-02-admin-table-column.md) — `Attempts` column

Brainstorm report: None found

## Locked decisions

- Count `#essays` by `questionId` string hex (not unique users, not `grading_results` only)
- List item field `submissionCount`; mutation responses stay without required count
- Live `$match + $group` on current page ids (max 50) + sparse `{ questionId: 1 }` on `essays`
- UI column `Attempts` after Type

## Acceptance criteria

- List page shows `submissionCount`: 3 POST grade on the same question (including one AI fail) → 3; question with no essays → 0
- Essays without `questionId` do not increment the count
- Create/update/status responses do not require `submissionCount`
- `/admin/questions` shows an Attempts column; list invalidate after mutation refreshes the number
- Contracts + admin writing-questions service tests pass

## Open questions

None.

## Advice

`--advice` / kongming: GO on the essays-row definition. Next risk: `$in` with ObjectId (column stays 0) or missing index (COLLSCAN).
