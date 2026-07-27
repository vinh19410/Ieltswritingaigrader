---
phase: 3
title: "Nest react-pdf render + R2 artifact cache"
status: pending
priority: P1
effort: "1.5d"
dependencies: [2]
---

# Phase 3: Nest react-pdf render + R2 artifact cache

## Overview

Render `PdfExportDocument` with `@react-pdf/renderer` inside the Nest API, upload the bytes to R2
through the S3 API, and persist artifact metadata so repeat requests are cache hits.

The original plan put this on a Cloudflare Worker. That spike failed — see the Spike Log in
`plan.md`. Rendering now runs in the API's Node runtime, where react-pdf works without workarounds.

## Requirements

- Functional: `ensureGradingPdf(scope)` → render → R2 → `{ publicUrl, r2Key }`
- Functional: idempotent by `{ scopeType, scopeId, templateVersion, locale }`
- Functional: Vietnamese diacritics render correctly (bundled Noto Sans, registered for all styles)
- Non-functional: render off the request path, bounded concurrency, PDF magic check before mark ready

## Architecture

```text
apps/api/src/grading/pdf/
  grading-pdf-template.tsx      A4 layout from the shared document shape
  grading-pdf-renderer.ts       Font.register + render to bytes
  grading-pdf-storage.ts        PutObject to R2 via @aws-sdk/client-s3
  grading-pdf-artifact.service  build document → render → upload → upsert artifact
```

## Related Code Files

- Create: `apps/api/src/grading/pdf/grading-pdf-template.tsx`, `grading-pdf-renderer.ts`, `grading-pdf-storage.ts`, `grading-pdf-artifact.service.ts`
- Create: `apps/api/src/grading/pdf/assets/NotoSans-Regular.ttf` (copied from `apps/web/public/fonts`)
- Modify: `apps/api/.env.example` — **add** `GRADING_PDF_PUBLIC_URL`, `GRADING_PDF_BUCKET_NAME` (the file currently declares no `R2_*` keys at all, so these are new entries rather than edits)
- Modify: `grading.module.ts`
- Docs: R2 bucket + public access runbook snippet

## Implementation Steps

1. Move the template and renderer from the abandoned worker package into `apps/api`, registering the bundled Noto Sans font for every text style.
2. Ensure the font file ships with the built API (nest-cli asset copy), not just in the source tree.
3. R2 upload through `@aws-sdk/client-s3` with the existing `CLOUDFLARE_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` credentials, into the grading-PDF bucket.
4. Artifact Mongo collection + ensure API (auth + ownership).
5. Unit tests: renderer emits `%PDF-` bytes and embeds the Unicode font; storage builds the expected key and content type; artifact idempotency skips a second render.

## Success Criteria

- [ ] Ensure for owned submission returns https publicUrl.
- [ ] Object readable anonymously via URL; listing disabled (verified by operator after deploy).
- [ ] Replay ensure is a cache hit (no second render) when version unchanged.
- [ ] Rendered PDF contains Vietnamese diacritics, asserted in a test.
- [ ] Nest treats an unset `GRADING_PDF_PUBLIC_URL` as "server PDF disabled" instead of erroring.

## Risk Assessment

- Render CPU on the API host — bounded concurrency (phase 6); render never blocks a grading response.
- Font asset missing from the build output would silently break Vietnamese text — covered by a test that asserts diacritics survive a render.

## Security Considerations

- Escape/plaintext only in PDF text nodes.
- Unguessable objectKey generated server-side with `crypto.randomUUID()` (Node built-in — repo has no ulid/uuid dependency today, do not add one), never client-supplied.
- `R2_PUBLIC_URL` is already consumed as a **trusted image-host allowlist** input for sample/rewrite visuals (`sample-essay-framework.service.ts:177`, `grading-rewrite-source.ts:43`, `grading-question-source-identity.ts:36`). Student PDFs therefore use a **separate** bucket/domain so the visual allowlist does not implicitly cover report PDFs.
- Verify bucket config: public `GetObject` only, `ListBucket` denied, no directory index.
- Use dedicated public base URL env `GRADING_PDF_PUBLIC_URL` (separate from `R2_PUBLIC_URL` image allowlist).
