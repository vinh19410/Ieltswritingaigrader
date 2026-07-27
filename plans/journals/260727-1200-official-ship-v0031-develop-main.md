# Official Ship: develop → main (v0.0.31)

**Date**: 2026-07-27 12:00  
**Severity**: Medium (delivery-path cutover; silent email failure mode)  
**Component**: Grading delivery, Task 1 severity, Admin users, Teacher UX  
**Status**: Resolved  

---

## What Happened

Official ship WriteBuddy **v0.0.31** from develop → main (promoted from `0.0.31-beta.3`). Tracking issue **#97**.

Product landed in this release:

- **Task 1 severity taxonomy** (#95) — enforced rewrite feedback + UI badges (`critical`/`major`/`minor`/`low`)
- **PDF removal + auto-email deep-link** (#93) — server emails `{WEB_APP_ORIGIN}/submissions/{id}` after grade; no client PDF export
- **Admin users list/detail** (#84/#91) — overall band list + read-only user history
- **Teacher framing / rewrite / loading/email polish** (#81)

Pre-landing review flagged one critical ops gap: deploy checklists listed `RESEND_*` but omitted `WEB_APP_ORIGIN`. Fixed in `docs/deployment-guide.md` + `docs/docker-hub-vps-deploy-runbook.md` before cutover. Tests **580/580**, typecheck green. Merge conflicts with main resolved keeping develop (version bump + admin users nav).

---

## The Brutal Truth

This ship feels bigger than a patch number suggests. We deleted the entire grading-PDF surface and replaced it with "trust the email + deep link" — then almost shipped docs that would let an operator promote without `WEB_APP_ORIGIN`. That is the worst kind of failure: not a crash, a silent no-op. `GradingEmailService` skips when origin is unset or non-https (`grading-email.service.ts` ~69–148). Post-PDF-removal, that means **no PDF UI and no email**. Users finish a grade and get nothing. We caught it in review, not in prod — relief, not triumph. The exhausting part is how easy it is to update RESEND keys in a checklist and forget the one env that makes the URL real.

Merge conflicts on version + admin users nav were tedious but honest: main and develop both moved; we kept develop. Correct call. Still annoying at ship time.

---

## Technical Details

- **Version**: `0.0.31-beta.3` → `0.0.31` (workspace + api + web package.json)
- **Tests**: 580 pass / 0 fail — contracts 77, web 114, api 389 (~11.8s turbo wall)
- **Typecheck**: pass (~11.6s); blog Astro deprecation hints only, non-blocking
- **Critical finding (fixed)**: `WEB_APP_ORIGIN=https://<web-origin>` added to cutover env lists; verify `/opt/writebuddy/.env` before promote
- **Email path**: idempotent `{userId,submissionId}` pending lock + daily cap; soft-fail so grade never throws; verified-email gated; `emailGradingPdf` defaults `true` for missing user-settings docs (intentional #93 blast radius)
- **Merge**: conflicts with main on version strings + admin users nav — resolved keep develop
- **Auth scout**: admin `/admin/users*` gated (`AuthGuard`+`AdminGuard`, `AdminGate`); submission detail scoped by `userId`+`ObjectId` — no IDOR found in pre-landing review

---

## What We Tried

1. Pre-landing review on `origin/main...HEAD` — surfaced critical `WEB_APP_ORIGIN` gap; docs patched before ship.
2. Full `pnpm test` + `pnpm run typecheck` — both green; no test regressions from PDF removal / severity / admin.
3. Resolve develop↔main conflicts by keeping develop's version + admin users nav (develop was ahead on product surface).

Nothing failed the gate after the docs fix. Optional cleanups deferred: unused `findOwned`, unused `SEVERITY_BADGE_LETTER`, stale contracts "Download and email" comment.

---

## Root Cause Analysis

The critical gap was a **contract change without checklist parity**. #93/#94 made report delivery server-email-only. Deploy docs still described the old world (Resend keys = email works). Wrong: without an https `WEB_APP_ORIGIN`, Resend can be configured and the service still skips. Root cause = cutover docs lagged the delivery architecture by one release cycle. Review caught it because someone traced `autoSendAfterGrade` instead of trusting the env list.

Merge conflicts were routine branch divergence: stable main lagged develop's admin/version bumps.

---

## Lessons Learned

- When you remove a fallback delivery channel (PDF), **every silent skip in the remaining path becomes a P0**. Document the env, and prefer loud startup/health fail when Resend is set but origin is missing (still optional follow-up).
- Cutover checklists are part of the product contract after a delivery-path change — not "just docs."
- Defaulting `emailGradingPdf` to `true` for legacy users is a product blast radius decision; keep it explicit in ship notes so nobody "fixes" it silently later.
- Keep develop on conflict for version + nav when develop owns the feature set being shipped — don't invent a hybrid.

---

## Next Steps

- [ ] Verify prod `/opt/writebuddy/.env` has https `WEB_APP_ORIGIN` on live cutover (if already from beta, still confirm).
- [ ] Optional: fail health/startup when Resend configured but `WEB_APP_ORIGIN` missing/non-https.
- [ ] Optional cleanup: dead `findOwned`, `SEVERITY_BADGE_LETTER`, stale contracts comment.
- [ ] Close tracking issue #97 after main merge + CI/local verify confirms green.

---

*Authority: chronological work record only — not product/ADR authority.*  
*Pre-landing review: `plans/reports/reviewer-2026-07-27-ship-official-v0031.md`*  
*Test report: `plans/reports/tester-2026-07-27-ship-official-v0031.md`*
