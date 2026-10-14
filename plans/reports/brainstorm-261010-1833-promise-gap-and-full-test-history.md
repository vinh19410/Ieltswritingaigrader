# Brainstorm: sửa promise gap + Full Test durable history

Date: 2026-10-10 · Branch base: `develop` · Direction chosen by user: **A + B**

## Evidence (verified)

- Drills module removed in `057d76d`, but landing still advertises "Luyện tập thích ứng" (`apps/web/src/i18n/locales/{vi,en}/auth.json` `landing.features.drills`, rendered at `apps/web/src/app/components/landing-page.tsx:64`) and `packages/contracts/src/pricing-tiers.ts` promises "Bài tập luyện viết" on Free + Premium.
- Premium lists "Lịch sử bài viết (sắp ra mắt)" although submission history is live.
- Pro tier `available: false`; "Theo dõi tiến độ" already free via `/tracking`.
- `full_test_sessions` already persisted (`FullTestSessionService.create` + `findOwned`, index `{userId, createdAt}`) → B is read surfaces only, no migration.
- B scope pre-written in issues #121–#126 + `plans/reports/advise-260803-1944-full-test-durable-history.md` (decisions resolved 2026-08-03).

## Contract

**Outcome**
- A: every feature claim on landing + pricing matches a live feature.
- B: a Full Test attempt is reviewable after closing the tab: deep-link results page, combined email CTA, history row per session.

**Constraints**
- Reuse `fullTestOverallBand` (`packages/contracts/src/full-test-band.ts`); no duplicated band math.
- Session reads owner-scoped via `findOwned`; foreign/guessed id → 404.
- Zustand stays fallback for just-submitted attempt only.
- Single-essay email + idempotency key (sessionId) unchanged.
- vi + en locales updated together; features merge into `develop`.

**Non-goals**
- Rebuilding drills / adaptive practice (option C — later bet).
- Redesigning Pro tier or pricing amounts.
- Resume mid-attempt, Full Test-specific analytics, teacher/cohort (from advise report).
- Hiding Task1/Task2 standalone rows (decision: label "Full Test", not hide).

**Acceptance criteria**
- A: grep for drills/"bài tập luyện viết"/"sắp ra mắt" in landing + pricing returns no stale claim; landing drills card replaced by a real live feature (e.g. progress/error tracking); typecheck green.
- B: per-issue acceptance in #121–#126, notably: `/full-test/results?sessionId=X` in fresh tab renders pair + overall band; foreign id → 404 with unit test; email CTA → session page; history shows one paired row + "Full Test" badge on standalone tasks.
- `pnpm run typecheck`, `pnpm test` green.

## Trade-offs

- A first (cheap, trust fix) vs. bundling into B PR: separate PR keeps B review focused; fails only if copy decisions stall.
- B depends on Full Test being used; fails first if usage is negligible — mitigated because backend persistence already exists (low sunk cost).

Better approaches: none — recommended direction is the requested one (sessions already persisted; spec already split into ordered issues).

## Suggested order

1. A — one PR (copy + pricing contracts).
2. B Phase A — #121 → #122 → #123 → #124.
3. B Phase B — #125 → #126.

## Unresolved questions

- Landing card replacing "Luyện tập thích ứng": use "Theo dõi lỗi & tiến độ" or another live feature?
- Pro tier list still shows "Theo dõi tiến độ" (already free) — leave while Pro hidden, or fix now?
