---
phase: 3
title: "CF Worker react-pdf + R2 + Nest client"
status: pending
priority: P1
effort: "1.5d"
dependencies: [2]
---

# Phase 3: CF Worker react-pdf + R2 + Nest client

## Overview

Ship Cloudflare Worker that renders `PdfExportDocument` with `@react-pdf/renderer`, writes PDF to R2, returns public URL. Nest service authenticates to Worker and persists artifact metadata.

## Requirements

- Functional: Nest `ensureGradingPdf(scope)` → Worker → R2 → `{ publicUrl, r2Key }`
- Functional: idempotent by `{ scopeType, scopeId, templateVersion, locale }`
- Non-functional: Worker rejects bad auth; render timeout; PDF magic check on Nest before mark ready

## Architecture

```text
apps/pdf-worker/ (or workers/grading-pdf/)
  → fetch POST /render { document, objectKey }
  → verify service token
  → renderToBuffer(<GradingPdfDocument />)
  → env.GRADING_PDF_BUCKET.put(objectKey, bytes, { httpMetadata: { contentType: 'application/pdf' } })
  → { publicUrl: `${R2_PUBLIC_URL}/${objectKey}` }

Nest GradingPdfClient
  → build document from Mongo
  → call Worker
  → upsert grading_pdf_artifacts
```

## Related Code Files

- Create: `workers/grading-pdf/` (wrangler.toml, src/index.ts, react-pdf template)
- Create: `apps/api/src/grading/pdf/grading-pdf-worker.client.ts`, `grading-pdf-artifact.service.ts`
- Modify: `apps/api/.env.example` — **add** `GRADING_PDF_WORKER_URL`, `GRADING_PDF_WORKER_SECRET`, `GRADING_PDF_PUBLIC_URL` (the file currently declares no `R2_*` keys at all, so these are new entries rather than edits)
- Modify: `grading.module.ts`
- Docs: deploy worker + R2 public access runbook snippet

## Implementation Steps

1. Spike `@react-pdf` on Workers with `nodejs_compat`, proven by a local `wrangler dev` run (workerd + miniflare R2 binding, no Cloudflare login) that returns real `%PDF-` bytes; fail fast if blocked → document fallback.
2. Implement minimal A4 template from shared document shape.
3. R2 bucket binding + public URL via `R2_PUBLIC_URL`.
4. Nest client + artifact Mongo collection + ensure API (auth+ownership).
5. Unit tests: Worker auth fail; Nest mocks Worker; artifact idempotency.

## Success Criteria

- [ ] Ensure for owned submission returns https publicUrl.
- [ ] Object readable anonymously via URL; listing disabled (verified by operator after deploy).
- [ ] Replay ensure is cache hit (no second Worker render) when version unchanged.
- [ ] Local `wrangler dev` render returns a valid PDF and stores it in the local R2 binding.
- [ ] Nest treats an unset `GRADING_PDF_WORKER_URL` as "server PDF disabled" instead of erroring.

## Risk Assessment

- Workers memory/CPU — keep template simple; no images except small logo if needed.
- ESM bundling — use wrangler + documented react-pdf Worker recipes.

## Security Considerations

- Service token required; no public Worker render for arbitrary JSON without secret.
- Escape/plaintext only in PDF text nodes.
- Unguessable objectKey generated server-side with `crypto.randomUUID()` (Node built-in — repo has no ulid/uuid dependency today, do not add one), never client-supplied.
- `R2_PUBLIC_URL` is already consumed as a **trusted image-host allowlist** input for sample/rewrite visuals (`sample-essay-framework.service.ts:177`, `grading-rewrite-source.ts:43`, `grading-question-source-identity.ts:36`). Putting student PDFs on that same public host widens what that hostname serves. Decide explicitly: reuse the existing public domain, or provision a **separate** bucket/domain for grading PDFs so the visual allowlist does not implicitly cover report PDFs.
- Verify bucket config: public `GetObject` only, `ListBucket` denied, no directory index.
- Use dedicated public base URL env `GRADING_PDF_PUBLIC_URL` (separate from `R2_PUBLIC_URL` image allowlist).
- Authenticate Nest→Worker with HMAC over timestamp + body hash; reject clock skew >5 minutes.
