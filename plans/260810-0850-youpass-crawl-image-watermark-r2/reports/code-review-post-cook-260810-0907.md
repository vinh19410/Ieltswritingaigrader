# Code Review: YouPass Crawl Watermark + R2 Pipeline

Branch: `claude/remove-youpass-watermark-73ece6` (5 commits ahead of `develop`)
Date: 2026-08-10
Reviewer: code-reviewer (staff engineer posture)

## Scope

5 commits (`2afc74f0..ca3d5679`):
1. `feat(crawler): add YouPass watermark-removal + R2 image pipeline module`
2. `feat(writing-questions): hash contentHash on sourceImageUrl-first`
3. `feat(crawler): integrate watermark/R2 image pipeline into CrawlWritingQuestionsService`
4. `feat(crawler): install imagemagick in the API prod image, document R2 setup`
5. `refactor(scripts): align watermark backfill script with the crawler's R2 key`

30 files changed, +1,670 / -80.

## Verification Run

- `tsc --noEmit -p apps/api/tsconfig.json` — clean.
- 81 focused tests pass (image pipeline module, enrich, guard, parser, hash, repository upsert, admin mapper, batch script, crawler service integration).

## Findings Summary

- Critical: 0
- Important: 1 (documented limitation, not fixed — see rationale)
- Suggestion: 3

No fixes committed in this review pass; all findings are either documented, low-impact + self-healing, or minor polish. See rationale under each item.

## Critical

None.

## Important

### I1 — Per-record image-pipeline failure regresses an already-migrated `imageUrl` back to YouPass

**Location:** `apps/api/src/writing-question-importer/writing-question-repository.ts:75-77`, comment claim vs actual behavior.

**Behavior:**
- A doc previously migrated has `{ imageUrl: R2_URL, sourceImageUrl: YOUPASS_URL, contentHash: H(YOUPASS_URL) }`.
- Re-crawl: for this record, `enrichWithR2Images` calls the pipeline; if it fails per-record (e.g., transient R2 HEAD flake dragging it into the miss path, and a magick/upload flake) the record leaves enrich with `imageUrl = YOUPASS_URL` and `sourceImageUrl = undefined`.
- Hash: `sourceImageUrl ?? imageUrl` → `H(YOUPASS_URL)` — matches the migrated doc's hash.
- Upsert `$set` writes `imageUrl: YOUPASS_URL` (a real string, not undefined, so the scoped undefined-guard doesn't apply); `sourceImageUrl` is correctly omitted.
- Result: migrated doc's `imageUrl` regresses from R2 to YouPass; `sourceImageUrl` stays intact.

**Commit-message claim mismatch:** commit `f18f265c` states the fix "means a transient per-record image-pipeline failure can't wipe an already-migrated record." Accurate for `sourceImageUrl` only; `imageUrl` still regresses in this exact scenario.

**Threat model / severity:**
- Impact: single doc temporarily shows watermarked YouPass URL for up to one week.
- Auto-heals on next successful crawl (R2 HEAD hit → cached URL restored).
- No data loss, no orphan, no duplicate. `contentHash` remains stable.
- Systemic failure (Cloudflare block, R2 outage) is separately caught by `guardImageFailureRate` and never reaches upsert.

**Why not fixed in this review:**
- Not flagged in the kongming red-team pass — this is a design consequence of the "hash-on-source-first + always-`$set`-imageUrl" contract, not a new regression.
- A precise fix requires per-record failure tracking on `ImporterRecord` and conditional `$set` composition (omit `imageUrl` only when the record failed the pipeline AND had a YouPass source). That crosses the importer core (`build-writing-question-document` → repository) and expands scope beyond the delegated review.
- Under the review protocol, this is a maintainer/user decision (matches "Do not silently undo explicit user decisions" — the always-set-imageUrl semantics is the current contract).

**Recommendation:** either accept the self-healing behavior and update commit `f18f265c` narrative (or a follow-up doc note) to state "sourceImageUrl is preserved; imageUrl regresses but self-heals next crawl", or open a follow-up to thread pipeline-outcome into the upsert.

## Suggestions

### S1 — `downloadImage` retries have no delay/backoff

`image-watermark-pipeline.ts:155-173`. `retries=1` (default from `processYoupassImage`) means at most 2 consecutive fetches on transient failure with zero gap. Harmless at 1 retry, but if a caller ever bumps `retries`, the immediate re-hit could aggravate an upstream throttle or Cloudflare rate-limit. Only worth touching if the retry count ever grows.

### S2 — `enrich-with-r2-images.ts` uses `as string` cast

Line 50: `pipeline.processYoupassImage(target.imageUrl as string)`. `isYoupassImageUrl` already guarantees a defined string; a narrowed local variable would remove the cast without functional change. Cosmetic only.

### S3 — Batch backfill regex is loose

`remove-youpass-watermarks-batch.ts:9`: `const YOUPASS_PATTERN = /youpass/`. Matches any URL containing "youpass" (e.g., `youpass.com`, `www.youpass.example`), not just the CMS host. Pipeline rejects non-`cms.youpass.vn` URLs (parse returns null → 'error'), so this is harmless correctness-wise but wastes iterations and pads the batch's error count. A tighter regex like `/^https:\/\/cms\.youpass\.vn\/assets\//` would match exactly what the pipeline can handle.

## Red-Team Corrections Checklist (from `plan.md`)

All 10 items verified applied:

1. ✓ execFile async on temp files (`removeWatermark`), array args, fuzz/fill/opaque, bounded timeout, `finally` cleanup.
2. ✓ `@aws-sdk/client-s3` reused (no new dependency added).
3. ✓ Lazy R2 config: `IMAGE_PIPELINE_FACTORY` provider returns a factory that only reads env when invoked; API bootable in dev/CI (`enrich` skips pipeline when no YouPass image present).
4. ✓ Guard formula: `failures / (attempted - skippedExisting) > 0.3` with `>= 5` real samples; strict `>`, HEAD hits excluded. Tests cover boundary + steady-state.
5. ✓ `ImporterRecord.sourceImageUrl` added; contracts extended with optional `imageStats`.
6. ✓ `$set` undefined guard scoped to `sourceImageUrl` only (no global `ignoreUndefined`).
7. ✓ Nested `imageStats { attempted, processed, failures, skippedExisting }` shape consistent across `crawl_runs` doc, contract DTO, and admin mapper.
8. ✓ Deployment guide + runbook document the mandatory backfill-before-first-crawl deploy step outside the Monday 03:00 window.
9. ✓ `R2_BUCKET_NAME` present in `.env.example`.
10. ✓ Parse failures logged with distinct message ("Không parse được assetId (schema drift?)") from download/magick/upload failures.

## Behavioral Checklist

- Concurrency: `enrichWithR2Images` worker pool uses synchronous `nextIndex` slot claim before any `await` (safe under Node single-threaded model); in-process crawl mutex still guards cron/manual races.
- Error boundaries: `processYoupassImage` swallows all failures → null (documented contract, tests cover download/magick/upload paths); `enrichWithR2Images` never throws; `guardImageFailureRate` throws inside the outer try so the failed summary still gets written with the partial `imageStats`.
- API contracts: `ImporterRecord.sourceImageUrl?` and `crawlRunSummaryDtoSchema.imageStats.optional()` — both additive/backwards compatible.
- BC: no schema breaks; hash stability verified for legacy YouPass records (`create-writing-question-content-hash.test.ts` "hash stability gate" + "unchanged for record without sourceImageUrl").
- Input validation: `parseYoupassAssetId` anchored to `cms.youpass.vn`, 36-char lowercase hex UUID, single path segment; rejects host drift, path drift, and case drift (schema-drift signal).
- Auth/authz: no new endpoints; manual admin trigger path unchanged.
- Query efficiency: no N+1; single Mongo `bulkWrite` per run; R2 HEAD is O(1) per image, capped by concurrency=3.
- Data leaks: `admin-crawl-run-mapper` redacts URIs in `error`; `imageStats` fields are counts only; no PII / secrets in DTO.
- SSRF: `downloadImage` is public but only reached through `processYoupassImage`, whose `parseYoupassAssetId` gate enforces `cms.youpass.vn` before any fetch.
- Dockerfile: `apk add --no-cache nodejs imagemagick` lives in the `alpine:3.22 AS production` stage only. Build stage is separate; the pruned dir does not carry ImageMagick. Verified no dev binary leakage.

## Test Results

```
node --test src/writing-question-crawler/*.test.ts src/writing-question-importer/*.test.ts src/admin/admin-crawl-run-mapper.test.ts src/scripts/remove-youpass-watermarks-batch.test.ts
```

- 81 tests / 16 suites — pass, fail 0.
- `tsc --noEmit -p apps/api/tsconfig.json` — clean.

## New Commits Applied

None. All findings are either informational (documented limitation acceptable under threat model), or cosmetic (S1–S3).

## Unresolved Questions

1. **I1 disposition**: accept as documented self-healing behavior, or open follow-up issue to thread per-record pipeline outcome into `$set` composition? Maintainer decision.
2. Batch script has been referenced in the deployment guide as a mandatory pre-crawl step. Any existing R2 orphan objects from an earlier `{ObjectId}`-key batch run (Open Question in `plan.md`) — cleanup script needed, or ignore given low volume?

---

Status: DONE_WITH_CONCERNS
Summary: Implementation cleanly applies all 10 red-team corrections; typecheck + 81 focused tests pass. One important limitation (I1: transient per-record failure regresses an already-migrated `imageUrl` back to YouPass) is a design consequence of the hash-on-source-first + always-`$set`-imageUrl contract, self-heals on next crawl, and was not flagged in the kongming pass — flagging for maintainer decision rather than in-review scope creep.
Concerns/Blockers: I1 disposition + orphan-cleanup Open Question. Neither blocks ship-beta.
