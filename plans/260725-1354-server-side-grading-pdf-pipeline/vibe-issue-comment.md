## Pipeline execution — `ak:vibe --ship --beta`

### Implementation

- Branch: `feat/issue-83-server-pdf-workers-r2` (from `develop`)
- Plan: [plans/260725-1354-server-side-grading-pdf-pipeline/plan.md](plans/260725-1354-server-side-grading-pdf-pipeline/plan.md)
- Mode: `beta`
- Route: `feature`
- Scope this run: **phases 1–6**. Phase 7 (Resend delivery/bounce webhooks, P2) is deferred to a follow-up issue.

Reuses the existing validated plan; no duplicate plan created. Both gates re-run before implementation.

### Validation gate outcome

Verification pass: 18 claims checked, 17 verified, 1 stale reference corrected (`apps/api/.env.example` declares no `R2_*` keys today, so phase 3 adds them rather than editing them). Full log lives in the plan's `## Validation Log`.

Three decisions confirmed and propagated into the plan:

| # | Decision |
|---|----------|
| 1 | **No hard cutover.** The server PDF path activates only when `GRADING_PDF_WORKER_URL` is configured; otherwise the existing client html2canvas path keeps serving download and email. Deleting the client renderer moves to a follow-up issue after the Worker is live. |
| 2 | **Phase 7 deferred.** Enabling raw body parsing risks regressing multipart `grading/from-file`, and delivery tracking is not required for the PDF cutover. |
| 3 | **Worker spike proven locally.** `wrangler dev` with workerd plus a local R2 binding must render real PDF bytes; provisioning and deploying to Cloudflare stays an operator runbook step. |

### Acceptance criteria

- [ ] After grading, PDF eventually appears on R2 without user click
- [ ] Download and email share the same `publicUrl`
- [ ] On the server path, the Resend payload carries no PDF attachment bytes and the UI never uploads a PDF
- [ ] With `GRADING_PDF_WORKER_URL` unset, download and email keep working through the existing client path
- [ ] Full Test combined PDF rebuilds from a durable server session; enqueued once, not per `gradeEssay`
- [ ] Email waits for the artifact to be ready (or soft-fails) before sending
- [ ] Worker rejects unauthenticated calls (HMAC); R2 listing denied; keys from `crypto.randomUUID()`
- [ ] Focused tests plus typecheck pass; architecture docs updated

### Pipeline state

- [x] Worktree and branch created
- [x] Existing plan reused
- [x] Plan validated
- [x] Plan red-teamed
- [x] Issue labeled `in progress` before implementation
- [ ] Implementation complete
- [ ] PR reviewed and fixed
- [ ] Merged and beta CI green

### Note on CI

`.github/workflows/deploy-api.yml` only triggers on pushes to `main`, so no automated checks run against a PR into `develop`. The merge gate for this run is local verification: `pnpm typecheck`, `pnpm test`, `pnpm check`.
