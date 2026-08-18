---
title: Plan Task 2 sample templates and cohesion
date: 2026-08-18
summary: "Sample-only plan: PDF roles + CC functions + bump version; blocked by #225 and 1218"
---

# Plan Task 2 sample templates and cohesion

## What happened
User: /ak-plan --github --advice cải thiện sample Task 2 (cohesive devices + template PDF + MAY counter). Parse `raw-data/Template_WT2_.pdf` → `raw-data/Template_WT2_.md` (8 slide).

Research: pipeline GET version+hash+normalize; type vào user nhưng `buildGenerationRules('task2')` bỏ type; prompt không CC/template. Hash không chứa generation prompt → phải bump `IELTS_WRITING_FRAMEWORK_VERSION`.

Kongming GO sample-only. Cấm sửa writing-guide (1204 owns). Default one-sided; balanced = discussion / discuss both / to what extent. Outweigh = Adv/Disadv + stance. Không lint CC fail-closed. Không prewarm fleet.

Red-team 3 lens. Accept: enum-only SYSTEM, keyword type-gated, regex không nuốt "Give reasons…", replace rubric 2-ý khi one-sided, cohesion 3 = reference+additive+result, smoke không tin 200 legacy, sửa citation hash. Reject: tách version T1/T2, GET 503, fleet prewarm, mở guide cùng PR.

## Decision
HOLD SCOPE. Plan `plans/260818-1230-task-2-sample-templates-and-cohesion/`. Issue #226 `ready to review`. blockedBy 1204 + 1218.

## Next steps
Không cook đến khi 1218 P2 + 1204 P1 (force c2 trước bump nếu cùng cửa sổ T1). `/ak:plan validate` optional. `/ak:cook` sau unblock, `--advice`.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
