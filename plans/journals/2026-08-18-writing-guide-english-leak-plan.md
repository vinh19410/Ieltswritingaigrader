---
title: Writing-guide English leak plan
date: 2026-08-18
summary: "Prod Task 1 writing-guide English: prompt bilingual + parser không chặn Latin EN. Lock A, issue 225."
---

# Writing-guide English leak plan

## What happened

Điều tra prod `writebuddy.io.vn/submit/6a156b2648e1713b2ca370c2?revise=false`. Public GET writing-guide của đề Task 1 pie (Australian New Car Sales) bake 100% English (`generatedAt` 2026-08-18, stamp `2026-08-16-v1`). Cùng ngày vài đề lân cận là tiếng Việt.

## Root cause

Prompt bilingual (1 dòng OUTPUT LANGUAGE VI; user line + few-shot + HARD LIMITS EN). Parser chỉ chặn foreign script. English Latin persist. Không systemic. Collocation cùng Flash, prompt VI-first, ra VI.

## Decision

Lock A (kongming GO, red-team không đảo parse-on-read):
- Harden prompt + checker generate/PATCH only
- Siết quote-SKIP (quoted-EN dài = FAIL)
- Không bump version, không prewarm fleet
- Force 1 id sau canary + snapshot; abort nếu 503; restore snapshot — không public GET recovery

## Next steps

- `/ak:cook` phase 1–2, giữ `--advice`
- Phase 3 ops sau SHA live
- Issue: https://github.com/vinh19410/Ieltswritingaigrader/issues/225

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
