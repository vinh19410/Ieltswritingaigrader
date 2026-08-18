## Branch

`develop`

## Plan

Admin **Sửa** câu hỏi rời popup → trang `/admin/questions/$questionId`. Admin xem + sửa writing guide, collocations, bài mẫu **đã generate**. **0 AI / 0 nút generate.**

- Plan: [plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/plan.md](plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/plan.md)
- Brainstorm report: None found
- Open questions: None

## Related

- Overlap: #196 (`plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/`) — generate + review dialog. Plan này **supersede dialog**; giữ list badges + publish warning. GET surface 200+`validity` thuộc plan này. 196 Phase 2 = **3 POST generate only** (đã amend).

## Acceptance criteria

- [ ] Pencil / deep-link `/admin/questions/$id` load `GET /admin/questions/:id` (draft/published/archived)
- [ ] Create vẫn Dialog; success → navigate `$id`; Save metadata **stay**
- [ ] 3 GET surface: 0 model; stale-parseable 200+`validity`; absent → empty tab (page không 404)
- [ ] 3 PATCH: parser validate; no-op không restamp `generatedAt`; guide/collo không restamp essay hash; essay PATCH / re-anchor restamp hash
- [ ] Published: Save guide/collo **hoặc** metadata prompt/task/image → spend warning; generate persist CAS không đè essay vừa QC
- [ ] T1 4 + T2 5 editors; 3 Save + nút Gắn lại hash; **0** generate
- [ ] `sampleAnswer` ≠ bài mẫu AI
- [ ] `pnpm --filter @writebuddy/contracts test`; `pnpm --filter @writebuddy/api test`; contracts build rồi `pnpm --filter @writebuddy/web typecheck`

## Cook

`/ak:cook plans/260817-1012-admin-question-dedicated-edit-page-and-editable-generated-learning-content/plan.md --advice`

Label: `ready to review`
