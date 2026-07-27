# Pre-Landing Review — official ship develop → main as v0.0.31

Date: 2026-07-26 (ship window 2026-07-27)
Diff: `git diff origin/main...HEAD`
Focus: apps/api, apps/web, packages/contracts, docs (agentkit/.claude skim-ignored)

## Status

**BLOCKED** — 1 critical ops/cutover gap after PDF removal.

Summary: Pre-Landing Review: 9 issues (1 critical, 8 informational)

## Pass 1 — CRITICAL

- [docs/deployment-guide.md:122] (+ [docs/docker-hub-vps-deploy-runbook.md:130]) Cutover env lists `RESEND_*` but omits `WEB_APP_ORIGIN`. After #93/#94, report delivery is server auto-email only; `GradingEmailService` silently skips when origin unset/non-https (`grading-email.service.ts:69-148`). Promoting without this env = no PDF UI and no email.
  Fix: Add `WEB_APP_ORIGIN=https://<web-origin>` to both deploy env checklists; verify `/opt/writebuddy/.env` (or equivalent) before main cutover. Optional: fail health/startup loudly when Resend configured but origin missing.

## Pass 2 — INFORMATIONAL

- [docs/project-overview-pdr.md:36] / [docs/project-overview-pdr.md:79] FR16 still "Implemented" client PDF export — feature deleted this ship.
  Fix: Mark FR16 removed/replaced by auto-email deep-link.

- [docs/project-roadmap.md:11] Still lists "owner PDF export" and Current state **v0.0.30**.
  Fix: Sync to v0.0.31 + auto-email delivery.

- [docs/system-architecture.md:21] 2026-07-25 PDF-email overview still reads as current alongside 2026-07-26 removal entry — contradictory operator guidance.
  Fix: Archive/strike the 07-25 PDF path as superseded.

- [docs/deployment-guide.md:7] Header still "Workspace release **v0.0.28**".
  Fix: Bump to v0.0.31 on ship.

- [package.json:4] / [apps/api/package.json:4] / [apps/web/package.json:4] Still `0.0.31-beta.3`.
  Fix: Official ship must promote workspace versions to `0.0.31` (expected ship-step if not done yet).

- [apps/api/src/grading/full-test-session.service.ts:53] `findOwned` unused after PDF ensure-path removal (create + email idempotency only).
  Fix: Delete or wire a read path; avoid dead API surface.

- [apps/web/src/app/components/grading-error-severity.ts:25] `SEVERITY_BADGE_LETTER` unused; UI uses full words via `getSeverityBadgeLabel` (incl. `low`).
  Fix: Remove letter map or switch badges to letters; align `docs/codebase-summary.md` "C/M/m" claim.

- [packages/contracts/src/grading-contracts.ts:297] Comment still says Full Test session id used for "Download and email".
  Fix: Comment = email idempotency / pairing only.

- [apps/api/src/user-settings/user-settings.service.ts:18] `emailGradingPdf` defaults `true` for missing docs — every legacy user without stored `false` gets auto-email after grade (product decision for #93; prior default was false).
  Fix: Confirm intentional blast radius for prod; no silent reverse — only change if product wants migration opt-out.

## Scout notes (no separate critical)

- Admin `/admin/users*` gated: class `AuthGuard`+`AdminGuard`; web `AdminGate`; submission detail scoped `userId`+`ObjectId` (`submission-query-helpers.ts:71-87`). No IDOR found.
- PDF product surface removed from modules/deps; leftover essay-upload PDF extraction is input OCR, not report export.
- Email HTML escapes labels/URL; `resultUrl` built server-side from https origin + submission id.
- Email idempotency: unique `{userId,submissionId}` pending lock + daily cap; soft-fail so grade path never throws.
- Full Test CTA deep-links one submission (Task1 preferred) by design; session id is send-key only — documented in system-architecture 2026-07-26 entry.
- Task 1 severity: taxonomy fill → enforcement → align → derive → band-filter → dedupe; contracts keep severity optional for legacy reads.

## Recommended actions before / during official ship

1. **Blocker:** set + document `WEB_APP_ORIGIN` in prod and deploy docs.
2. Bump versions `0.0.31-beta.3` → `0.0.31`.
3. Sync PDR/roadmap/architecture PDF claims.
4. Optional cleanup: dead `findOwned`, `SEVERITY_BADGE_LETTER`, stale contracts comment.

## Unresolved questions

- Is prod `/opt/writebuddy/.env` already carrying `WEB_APP_ORIGIN` from beta? (If yes, critical is docs-only; still verify.)
- Confirm mass default-`true` email for legacy users is accepted for stable.

