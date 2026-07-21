# Release v0.0.22 — Global Feedback FAB (develop→main)

**Date:** 2026-07-21
**Ship mode:** official (develop → main), PR [#53](https://github.com/vinh19410/Ieltswritingaigrader/pull/53)

## What shipped

Promotion of `develop` to `main` carrying the Global Feedback FAB ("Góp ý"): app-wide floating
button that persists user feedback to MongoDB. `userId` derived server-side from the Clerk token,
zod validation at the server boundary, PII-scrubbed page context (query/hash stripped, 500-char cap),
non-dismissable while submitting, hidden during Full Test, full en/vi i18n.

## Ship-time state (worth remembering)

- Started `/ak:ship official` reportedly on `fix/deploy-api-amd64-only`, but HEAD was actually on
  `develop` — the branch had switched between the first and subsequent git calls. Resolved by
  inspecting the commit graph before mutating anything.
- `main` was already **ahead** of `develop`: the amd64 deploy fix + v0.0.21 bump had shipped
  separately via PR #52 (merged 09:55). So the "official" ship was really a develop→main promotion
  of just the FAB feature, not a fresh feature-branch land.
- Merged `origin/main` back into `develop` (clean, no conflicts), then bumped 0.0.21 → **0.0.22**.

## Decisions

- Left 8 untracked CF-migration research/plan files **out** of the release (unrelated to FAB).
- Bumped to 0.0.22 (new patch on top of main's 0.0.21).

## Verification

- `pnpm test`: 142 pass / 0 fail (4/4 tasks).
- `pnpm run check`: typecheck + build green (8/8 tasks).
- Pre-landing review: 0 critical, 3 informational (per-user throttle suggestion, future stored-XSS
  note for any admin tool, client/server validation drift risk). None blocking.

## Follow-ups

- `tester` subagent failed with a model-access error (grok-4.5) — ran tests directly instead.
  Worth checking the tester agent's model config.
- Consider a per-user throttle guard on the feedback endpoint (currently global IP-based only).
