# Residual backfill report — issue #157

**Date:** 2026-08-10  
**Env:** dev Mongo `cluster0.krt7zvl.mongodb.net` / DB `ielts_writing_ai_grader`  
**Host guard:** passed  

## Code timeouts shipped

| Constant | Before | After |
|----------|-------:|------:|
| `DOWNLOAD_TIMEOUT_MS` | 15_000 | **60_000** |
| `MAGICK_TIMEOUT_MS` | 10_000 | **120_000** |
| `R2_TIMEOUT_MS` | 15_000 | **60_000** |

Magick raised to 120s after measuring residual asset `3808439c-…` (JPEG ~12.6MB → magick ~73s → cleaned PNG ~101MB). R2 raised so the large PNG PUT is not aborted at 15s.

## Residual progression (dev)

| Step | remaining_youpass | Notes |
|------|------------------:|-------|
| Start (#156 leftover) | 25 | |
| Batch c=10 (new 60s download/magick) | 19 | 6 ok; many concurrent `Request aborted` |
| Ops c=2 | 12 | partial recovery |
| Sequential + pause | 4 | flaky CDN/TLS under pipeline load |
| Final timeouts (magick 120 / R2 60) + retries | **0** | all residual migrated |

## Final

- `remaining_youpass` = **0**
- Invariant: residual from #156 cleared on dev

## Unrecoverable

None after retries.

## Non-blocking follow-up

- Watermark color-replace still can leave light-background chart residuals (eyeball quality; out of scope for #157).
- Batch default `CONCURRENCY=10` still stress YouPass/CDN; live crawler uses lower concurrency and is less exposed.
