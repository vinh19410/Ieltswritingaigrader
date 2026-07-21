---
date: 2026-07-21 13:40
topic: full test no response handling
---

# Full Test No Response Handling

**Date**: 2026-07-21 13:40
**Severity**: High
**Component**: Full Test grading flow
**Status**: Resolved

## Context

The Full Test path was failing on empty essays because blank content was still allowed through the request contract. The fix changed the flow so each task is handled independently: if a task body is blank or only whitespace, that task returns `no_response` with legacy-safe zero-band output and empty criteria, while the sibling task still goes through normal grading.

## What Happened

We were accepting empty `content` into the grading pipeline and then paying the cost downstream. That let the API reach the grader with a useless payload, which caused the full-test endpoint to blow up with `500 Internal Server Error` instead of returning a usable result. The important part is that the failure was not “the model is bad”; we shipped without a real empty-input path.

## Decisions

- Blank and whitespace-only tasks now resolve to `no_response`.
- Non-empty sibling tasks still grade normally.
- `Overall` stays weighted with Task 2 x2.
- The response contract keeps the task-specific union separate instead of collapsing everything into one generic shape.
- Quota accounting stays unchanged; `quota2` is preserved.

## Verification

- `pnpm run test:ci` exited 0.
- API tests: `72/72`.
- Contracts tests: `17/17`.
- Web tests: `52/52`.
- API, web, and contracts build/typecheck all passed.
- Astro still shows 14 old hints; none are part of this fix.

## Follow-up / Unresolved

- No immediate follow-up is required.
- The UI copy is now explicit in English and Vietnamese (`No response` / `Không có bài làm`).
