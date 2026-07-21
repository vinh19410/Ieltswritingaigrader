---
title: "issue-44-full-test-anti-cheat-proctoring"
description: "Client-side Full Test proctoring: fullscreen on Start, coalesced leave violations, warning modal x2, auto-submit on 3rd, persist count+essay on reload."
status: pending
priority: P1
effort: "1d"
tags: [full-test, proctoring, anti-cheat, client-only, tdd]
created: 2026-07-21
source_issue: "https://github.com/vinh19410/Ieltswritingaigrader/issues/44"
brainstorm: "plans/reports/brainstorm-260721-1207-full-test-anti-cheat-proctoring.md"
---

# issue-44-full-test-anti-cheat-proctoring

## Overview

Thêm lớp chống gian lận client-side cho Full Test (session 60'): ép fullscreen khi Start, đếm vi phạm khi rời bài (tab/blur/exit fullscreen/reload), modal cảnh báo 2 lần, lần 3 auto-nộp. **Không redesign UI**, không log server, không dừng đồng hồ khi away.

Source of truth: GitHub issue #44 + brainstorm `plans/reports/brainstorm-260721-1207-full-test-anti-cheat-proctoring.md`.

Ship mode (vibe): **beta** (`develop`) + merge/CI.

## Goals

| # | Goal | Priority |
|---|------|----------|
| 1 | Pure falling-edge/coalesced violation reducer + unit tests (TDD) | P1 |
| 2 | Persist `fullTestViolationCount` + live essay drafts in `app-flow-store` | P1 |
| 3 | Wire `useExamProctor` + warning dialog into session; Start requests fullscreen | P1 |
| 4 | Hide layout Back during active session; i18n vi/en; verify typecheck + unit tests | P1 |

## Resolved decisions (from brainstorm + plan)

| Topic | Decision |
|-------|----------|
| Approach | A: pure reducer + `useExamProctor` hook + dialog (not inline session, not layout-wide) |
| Coalescing | `isCompliant = visible && focused && (fullscreen \|\| fullscreenNotRequired)`; count +1 only on true→false falling edge; debounce ~300ms |
| Thresholds | count 1 → warn (remaining 2); count 2 → final warn; count ≥3 → `onForceSubmit` → existing `submitFullTest` |
| Teardown | active exitFullscreen on submit/timeup/force does **not** count |
| Fullscreen fail | degrade: `fullscreenNotRequired=true`, session still usable |
| Reload mid-session | restore count + essays; **+1 violation** on remount while session active |
| Back button | **hide** Back in `_fullscreen` when pathname is active full-test session (`/full-test` with questions set), not confirm dialog |
| Blur noise | keep blur as primary signal now; coalesce with visibility; do not demote yet |

## Out of scope

- CD-IELTS UI redesign (highlight, notes, review/flag, cut/copy/paste block)
- Server-side integrity logging
- Pausing timer while away
- Changing `submitFullTest` / grading API contracts

## Architecture

```text
Start click (setup)
  → requestFullscreen() [gesture]
  → setFullTestQuestions + navigate session

Session mount
  → hydrate essays from store
  → useExamProctor({ onWarn, onForceSubmit: submitFullTest, store count })
  → listeners: visibilitychange, blur/focus, fullscreenchange, beforeunload
  → debounce → pure reducer → maybe +1 count → warn or force submit

Submit / timeup / force
  → isTearingDown=true → exitFullscreen() → no violation
  → existing submitFullTest path unchanged
```

### New files

| Path | Role |
|------|------|
| `apps/web/src/app/components/full-test-proctor-violation-reducer.ts` | Pure reducer, no DOM |
| `apps/web/src/app/components/full-test-proctor-violation-reducer.test.ts` | node:test unit tests |
| `apps/web/src/app/hooks/use-exam-proctor.ts` | Event listeners, debounce, teardown, callbacks |
| `apps/web/src/app/components/full-test-proctor-warning-dialog.tsx` | Blocking AlertDialog |

### Modified files

| Path | Change |
|------|--------|
| `apps/web/src/app/app-flow-store.ts` | `fullTestViolationCount`, setters, persist in session snapshot; live draft setters |
| `apps/web/src/app/components/full-test-session.tsx` | Proctor hook, dialog, hydrate/persist drafts, teardown on submit |
| `apps/web/src/app/components/full-test-setup.tsx` | `requestFullscreen` on Start |
| `apps/web/src/routes/_fullscreen.tsx` | Hide Back when full-test session active |
| `apps/web/src/i18n/locales/{vi,en}/common.json` | `fullTest.proctor.*` keys |
| `apps/web/test/app-flow-store-full-test-session.test.ts` | Extend for violation count + live draft |

## Phases

| # | Phase | Status | TDD |
|---|-------|--------|-----|
| 1 | [Pure violation reducer + tests](./phase-01-start.md) | Pending | Write failing tests → implement reducer |
| 2 | [Store and live essay draft](./phase-02-store-and-live-essay-draft.md) | Pending | Extend store tests first |
| 3 | [Proctor hook, dialog, wiring](./phase-03-proctor-hook-dialog-and-wiring.md) | Pending | Manual matrix after unit green |
| 4 | [i18n, Back hide, verification](./phase-04-i18n-back-button-and-verification.md) | Pending | typecheck + unit tests |

## Success Criteria (global)

- [ ] Start → fullscreen when browser allows; layout session unchanged
- [ ] Leave #1 → modal "XIN HÃY QUAY LẠI BÀI LÀM", remaining shown
- [ ] Leave #2 → final warning modal
- [ ] Leave #3 → auto `submitFullTest` + navigate results
- [ ] Tab leave that fires blur+visibility = **1** count
- [ ] Intentional exitFullscreen on submit/timeup = **0** extra violation
- [ ] Mid-session reload: essays + count restored, count **+1**, no silent reset
- [ ] Fullscreen denied: still can take test; no fullscreen exit signal
- [ ] Back hidden during active `/full-test` session
- [ ] New files ≤200 LOC; kebab-case
- [ ] `submitFullTest` behavior preserved (quota, task2 error, results nav)
- [ ] Unit tests green; `pnpm --filter @writebuddy/web typecheck` green

## Test strategy (TDD)

1. **Reducer unit** (`node --test apps/web/src/app/components/full-test-proctor-violation-reducer.test.ts`) — all event sequences first.
2. **Store unit** — extend existing `apps/web/test/app-flow-store-full-test-session.test.ts`.
3. **Manual / smoke** — 3 leaves → force submit; teardown; reload; fullscreen denied (devtools).
4. No mandatory Playwright e2e in this plan (browser APIs flaky in CI); optional later.

## Risks

| Risk | Mitigation |
|------|------------|
| Blur false positives (IME, DevTools) | Coalesce + 300ms debounce; watch post-ship |
| Double-count tab leave | Falling-edge compliance only |
| Session file grows >200 LOC | Hook + dialog + reducer extracted |
| SPA Back bypasses beforeunload | Hide Back when session active |
| Forced submit while empty essays | Same as timer auto-submit today — intentional |

## Dependencies

- None on API/contracts.
- Reuses shadcn `AlertDialog`, existing `submitFullTest`, store persist keys.

## Open questions

- None for implementation (Back = hide; blur stays primary).

## Validation Log

### Format check
- `ak plan validate` → valid (2026-07-21)

### Verification Results
- Claims checked: 12
- Verified: 11 | Failed: 0 | Unverified: 1 (manual browser matrix post-impl)
- Tier: Standard
- Key evidence:
  - `full-test-session.tsx` (~195 LOC) has `submitFullTest` + `didSubmitRef` + timer `onTimeUp`
  - `app-flow-store.ts` already persists `task1EssayContent`/`task2EssayContent` in `wb_full_test_session`
  - Setup lives on questions tab (`questions.tsx` → `FullTestSetup` → navigate `/full-test`), not a separate fullscreen setup route
  - Session path: `/full-test`; results: `/full-test/results` (`routes/_fullscreen/full-test*.tsx`)
  - `AlertDialog` (Radix) available for blocking modal
  - Unit tests use `node:test` pattern (`apps/web/test/app-flow-store-full-test-session.test.ts`)

### Autonomous validation decisions (vibe, no blocking interview)
- Reload penalty: detect via `sessionStorage` latch set in `beforeunload`, apply +1 once on next mount — avoids StrictMode double-count
- Back hide: only when `pathname === "/full-test"` (session), not results
- Fullscreen request stays on Start button in `FullTestSetup` (user gesture)

### Whole-Plan Consistency Sweep
- Zero unresolved contradictions after path clarification

## Red Team Review

| # | Severity | Lens | Finding | Disposition | Action |
|---|----------|------|---------|-------------|--------|
| 1 | High | Failure | StrictMode remount could double reload penalty | Accept | sessionStorage beforeunload latch only |
| 2 | High | Failure | Session already ~195 LOC; wiring risks modularization rule | Accept | extract hook+dialog+reducer |
| 3 | Medium | Assumption | Plan mentioned setup route; actual setup is questions tab | Accept | phase 4 uses pathname `/full-test` only |
| 4 | Medium | Security | Client-only proctor is bypassable | Reject | In-scope by product; no server integrity |
| 5 | Medium | Failure | blur false positives (IME) | Accept (monitor) | coalesce+debounce; no demote now |
| 6 | Low | Scope | Playwright e2e deferred | Accept | unit+manual sufficient for beta |

### Whole-Plan Consistency Sweep
- Applied path/latch decisions into implementation notes above; phase files already align.

## Cook handoff

```bash
/ak:cook --tdd --auto plans/260721-1223-issue-44-full-test-anti-cheat-proctoring/plan.md
```

<!-- slug: issue-44-full-test-anti-cheat-proctoring -->
