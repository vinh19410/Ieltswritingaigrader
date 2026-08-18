## Branch

`develop`

## Plan

[plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md](plans/260818-1230-task-2-sample-templates-and-cohesion/plan.md)

Brainstorm report: None found

## Summary

Cải thiện **sample essay Task 2**: mọi bài có cohesive devices; apply template giáo viên (`raw-data/Template_WT2_.md`) theo loại đề; MAY counter-argument.

**Không** sửa writing-guide (plan #225). Selector `type`+keyword → role đoạn. PDF = bản đồ role, không copy `Firstly/Secondly/I completely agree…` (CC Band 6 mechanical). Bump `IELTS_WRITING_FRAMEWORK_VERSION` để cache 4-part cũ miss; lazy GET; không fleet prewarm.

## Blocked by

- #225 writing-guide English leak — không bump cùng cửa sổ force c2
- Plan `260818-1218-task-1-image-grounded-learning-content` — cùng `sample-essay-prompt-builder.ts` (hunk T1); cook 1218 trước rồi mới bump

## Acceptance criteria

- [ ] 10 `TASK2_ESSAY_TYPES` map 1 template; keyword gated theo họ; `Give reasons for your answer` không = CAUSE
- [ ] Prompt T2: enum template/role + ≥3 cohesion function + cấm stem + don'ts §8
- [ ] Guide 2 cụm ý = claim set; mismatch → fallback, không bịa
- [ ] Version ≠ `2026-08-16-v1`; smoke không coi 200 4-section = essay mới
- [ ] 0 đụng guide prompt; 0 lint CC; 0 prewarm fleet; 0 đổi hard limit T1

## Open questions

None

## Advice

`--advice` (kongming): GO sample-only. Red-team 2026-08-18: hạ success "mọi bài đủ slot PDF"; enum-only SYSTEM; replace rubric 2-ý khi one-sided.
