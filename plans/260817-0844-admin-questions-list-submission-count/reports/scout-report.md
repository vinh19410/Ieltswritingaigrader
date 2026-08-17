---
title: "Scout — admin questions submission count"
created: 2026-08-17
---

# Scout Report

## Relevant Files

- `packages/contracts/src/admin-writing-questions-contracts.ts` — list/detail schemas; list items reuse `adminWritingQuestionResponseSchema`
- `apps/api/src/admin/admin-writing-questions.service.ts` — `list()` find+count only; `toResponse` no count
- `apps/api/src/admin/admin-writing-questions.service.test.ts` — fake DB single collection, no `aggregate`
- `apps/api/src/admin/admin-writing-questions.controller.ts` — `GET /admin/questions`
- `apps/api/src/grading/grading.service.ts` — insert `essays` with `submittedAt` + optional `questionId` before AI
- `apps/api/src/database/ensure-indexes.service.ts` — essays indexes lack standalone `{questionId:1}`
- `apps/web/src/app/components/admin-questions-table.tsx` — columns Title/Status/Task/Type/Updated/Actions
- `apps/web/src/app/components/admin-questions-list.tsx` — query + invalidate
- `apps/web/src/app/api-client.ts` — `fetchAdminQuestions` unparsed JSON
- `apps/api/src/submissions/submission-query-helpers.ts` — list essays + optional `$lookup` grading

## Findings

- Mở đề không ghi Mongo. Submit = `essays.insertOne`.
- Custom omit `questionId`.
- `grading_results` không có `questionId`.
- Plan `260815-0911-admin-generate-review-ai-surfaces-before-publish` overlap file table, không overlap data.

## Unresolved Questions

None after kongming GO A.
