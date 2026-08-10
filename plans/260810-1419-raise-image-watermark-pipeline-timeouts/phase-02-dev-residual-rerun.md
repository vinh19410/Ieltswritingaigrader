---
phase: 2
title: "Dev residual re-run"
status: pending
priority: P1
effort: "30m"
dependencies: [1]
---

# Phase 2: Dev residual re-run

## Overview

After code change, re-run `remove-youpass-watermarks-batch.ts` on **dev** for the residual 25 docs only, until remaining ≈ 0 or failures are documented as unrecoverable (non-timeout).

## Requirements

- Functional: residual YouPass `imageUrl` docs processed with new timeouts
- Safety: **dev Mongo only** — abort if URI host is not the known dev cluster
- Report: write short report under this plan's `reports/`

## Residual `_id`s (from #156 report)

```
6a16a00148e1713b2ca37801,6a16a00148e1713b2ca37805,6a16a00148e1713b2ca3780a,6a16a00148e1713b2ca3780d,6a16a00148e1713b2ca37818,6a16a00148e1713b2ca3781e,6a16a00148e1713b2ca37820,6a16a00148e1713b2ca3782e,6a16a00148e1713b2ca37835,6a16a00148e1713b2ca3785e,6a16a00148e1713b2ca37862,6a16a00148e1713b2ca378aa,6a16a00148e1713b2ca378ab,6a16a00148e1713b2ca378b0,6a16a00148e1713b2ca378c0,6a16a00148e1713b2ca378da,6a16a00148e1713b2ca3793e,6a78f8494f765b6855d914c5,6a78f8494f765b6855d914c7,6a78f8494f765b6855d914c9,6a78f8494f765b6855d914e0,6a78f8494f765b6855d914ea,6a78f8494f765b6855d914f0,6a78f8494f765b6855d914f2,6a78f8494f765b6855d91514
```

## Related Code Files

- Run (no modify expected): `apps/api/src/scripts/remove-youpass-watermarks-batch.ts`
- Read: prior report `plans/260810-1326-remove-youpass-watermark-dev-backfill/reports/backfill-report-20260810-1400.md`

## Implementation Steps

1. **Host guard:** print/parse `MONGODB_URI` host; require `cluster0.krt7zvl.mongodb.net` (dev) per prior report. Abort if different or empty.
2. Confirm R2 env present (same as prior backfill).
3. Run batch for residual IDs only (use script flags if available; else filter docs still on YouPass `imageUrl`).
4. Capture log under `plans/260810-1419-raise-image-watermark-pipeline-timeouts/reports/`.
5. Count remaining YouPass `imageUrl`; if >0, sample fail logs and classify (timeout vs other).
6. Document unrecoverable residuals if any.

## Success Criteria

- [ ] Host guard passed (dev only)
- [ ] Batch executed with new timeouts
- [ ] remaining ≈ 0 **or** remaining documented with non-timeout root cause
- [ ] Report written

## Risk Assessment

- Prod URI in worktree `.env` is the main risk — host guard is mandatory (red-team #1).
- If R2/magick missing in local env, ops re-run is **external blocker**; code ship can still proceed with report noting blocker.
