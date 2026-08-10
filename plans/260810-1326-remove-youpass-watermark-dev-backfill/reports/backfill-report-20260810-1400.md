# Backfill Report — Remove YouPass Watermark (dev)

**Date:** 2026-08-10  
**Issue:** https://github.com/vinh19410/Ieltswritingaigrader/issues/156  
**Env:** dev Mongo `cluster0.krt7zvl.mongodb.net` / DB `ielts_writing_ai_grader`  
**R2_PUBLIC_URL:** `https://cms.writebuddy.io.vn` (prod bucket, confirmed)

## Numbers

| Metric | Value |
|--------|------:|
| `youpass_total` (before) | 884 |
| `youpass_strict` | 884 |
| Error floor | 0 |
| `already_migrated_before` | 0 |
| Run 1 OK / errors | 811 / 73 (8.3%) |
| Run 2 (default timeout) OK / errors | 13 / 60 |
| Run 3 (temp MAGICK_TIMEOUT=60s, no commit) OK / errors | 35 / 25 |
| **Final `migrated_after`** | **859** |
| **Final `remaining_youpass`** | **25** |
| Final error rate | **2.83%** (≤ 5%) |
| Invariant `remaining + delta == total` | **hold** (25 + 859 = 884) |

## Logs

- Run 1: `plans/.../reports/backfill-run-20260810-134722.log`  
  - Start: `Processing 884 questions...`  
  - End: `Done: 811 ok, 73 errors in 358.8s`
- Run 2: `plans/.../reports/backfill-rerun-20260810-135404.log`  
  - `Done: 13 ok, 60 errors in 96.8s`
- Run 3 (temp 60s magick timeout, source restored): `plans/.../reports/backfill-rerun-timeout60-20260810-135713.log`  
  - `Done: 35 ok, 25 errors in 176.8s`

## Spot-check (Mongo)

3 random migrated docs:

| imageUrl prefix | sourceImageUrl |
|-----------------|----------------|
| `https://cms.writebuddy.io.vn/writing-questions/...` | `https://cms.youpass.vn/assets/...` |
| same | same |
| same | same |

R2 HEAD on sample URLs: **HTTP/2 200**.

## Browser / vision eyeball (3 R2 URLs)

| Sample | Watermark clean? | Notes |
|--------|------------------|-------|
| `.../04bb39cf-...png` (museum photo) | **yes** | Clean |
| `.../b546d8df-...png` (books) | **yes** | Clean |
| `.../8d831fbb-...png` (pie charts) | **partial residual** | Light gray YouPass text/logo still visible on white chart bg (color-replace drift) |

Score: **2/3 clean**. Residual watermark on light-background charts is known risk (plan); admin review remains failsafe.

## Error root cause

1. **Primary:** `MAGICK_TIMEOUT_MS = 10_000` too short for large images (e.g. 5864×3909 JPEG ~4MB → magick alone ~8.8s; under concurrency 10 often >10s). Bumping to 60s temporarily recovered +35.
2. **Secondary:** `DOWNLOAD_TIMEOUT_MS = 15_000` — remaining failures often log `Request aborted` (download abort), e.g. multi-MB assets from `cms.youpass.vn`.
3. Sample remaining fail assets are large (JPEG ~5–6k px or PNG 6000×4000 ~17MB).

Source file restored to `MAGICK_TIMEOUT_MS = 10_000` after ops re-run (no permanent code change in this task).

## Residual 25 doc `_id`s

```
6a16a00148e1713b2ca37801,6a16a00148e1713b2ca37805,6a16a00148e1713b2ca3780a,6a16a00148e1713b2ca3780d,6a16a00148e1713b2ca37818,6a16a00148e1713b2ca3781e,6a16a00148e1713b2ca37820,6a16a00148e1713b2ca3782e,6a16a00148e1713b2ca37835,6a16a00148e1713b2ca3785e,6a16a00148e1713b2ca37862,6a16a00148e1713b2ca378aa,6a16a00148e1713b2ca378ab,6a16a00148e1713b2ca378b0,6a16a00148e1713b2ca378c0,6a16a00148e1713b2ca378da,6a16a00148e1713b2ca3793e,6a78f8494f765b6855d914c5,6a78f8494f765b6855d914c7,6a78f8494f765b6855d914c9,6a78f8494f765b6855d914e0,6a78f8494f765b6855d914ea,6a78f8494f765b6855d914f0,6a78f8494f765b6855d914f2,6a78f8494f765b6855d91514
```

## Notes

- `updatedAt` bulk-overwrite on ~859 docs — admin UI sort by `updatedAt` shows a large "just edited" cohort; benign.
- User estimate ~313; actual `youpass_total` was **884**.

## Decision

- **Ops backfill for #156: DONE** with residual 25 (2.83% ≤ 5% AC).
- **Follow-up code issue:** raise `MAGICK_TIMEOUT_MS` (e.g. 60s) and `DOWNLOAD_TIMEOUT_MS` (e.g. 45–60s) in `image-watermark-pipeline.ts`, then re-run batch for residual 25 only.
- **Optional:** improve watermark algorithm for light-background charts (color drift); not blocking this ops task.
- Handoff residual 25 to crawler self-heal is alternative if timeouts fixed first (live crawler shares same timeouts).
