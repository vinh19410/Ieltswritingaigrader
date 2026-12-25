# QA report: fix/auth-return-and-late-results @ 4fc3dc0

- Branch: `fix/auth-return-and-late-results`, SHA `4fc3dc06e93aa4e76b47abf78a9ede8f09850aff` (worktree `/data/projects/wt-better-auth`, read-only, clean, not modified).
- Control: `e9aa06f` (develop baseline), built in a temporary checkout.
- Environment: local Vite preview (web :9000), local wrangler dev with local D1 (API :9001), Playwright Chromium. Heavy runs under `flock /data/projects/.writebuddy-heavy.lock`.
- No deploy, no push, no code edits, Staging and production not touched.

## Summary

| Item | Result | Note |
|---|---|---|
| A. Web tests | PASS | 473/473, 117 suites, 0 fail (`A-test.log`) |
| A. Typecheck | PASS | `tsc --noEmit` printed no errors (`A-typecheck.log`). The log has no exit marker; exit 0 came from the earlier run |
| A. Build | PASS | Exit 0, chunk-size warning only (`A-build.log`) |
| B1 Back during sign-in chunk load | PASS | Control e9aa06f: FAIL, blank page (`bodyChars 0`, `#root` 1 child) |
| B2 Return to `/submissions?page=2` | PASS | |
| B3 Sign-out, then another user | PASS | Covers menu sign-out (B3a) and sign-out in another tab (B3b) |
| B4 Old C4 path: sign-up → onboarding | PASS | Skip (B4a) and finish (B4b). Reload stays on `/submissions` |
| B5 Hostile returnUrl | PASS | `//example.com` and `https://example.com`, via sign-up and `/onboarding`. 0 external requests |
| B6a Single A → Back → single B | PASS | Control e9aa06f: FAIL (moved to `/results`, draft B lost) |
| B6b Single A → Full Test | PASS | Control e9aa06f: FAIL (moved to `/results`) |
| B6c Full Test → single | PASS | Control e9aa06f: FAIL (moved to `/full-test/results`, draft lost). Criteria changed, see below |
| B7a Stay on single page: auto-navigation | PASS | Reached `/results` by itself |
| B7b Stay on Full Test page: auto-navigation | PASS | Reached `/full-test/results` by itself |
| B7c Task 2 retry, stay on page | PASS | Retry held, then `/full-test/results` by itself |
| B8 Sign out while grading | PASS | No notice in either window. A's text not visible to B |
| B9 Regression | PASS | See list below |

## A. Commands

- `pnpm --filter @writebuddy/web test`: 473 tests, 473 pass, 0 fail, exit 0 (`A-test.log`).
- `pnpm --filter @writebuddy/web typecheck`: exit 0 (`A-typecheck.log`).
- `pnpm --filter @writebuddy/web build`: exit 0 (`A-build.log`).
- Shared packages `contracts`, `domain`, `db-d1` were built first. Before that, tests failed with ERR_MODULE_NOT_FOUND, which was a setup issue and not an app defect.

## B. Evidence

Evidence files are in this folder. Results are in `NEW-results-4fc3dc0.json` (merged by ID), `CD-results-4fc3dc0.json` and `C-results-4fc3dc0.json`. Control results are in `NEW-results-e9aa06f.json` and `CTL-run-e9aa06f*.log`.

- **B1**: held 41 chunks while Back was pressed. Back went to `/sign-in?returnUrl=%2Fsubmissions`. Final URL `/submissions`, `bodyChars 550`, `rootChildren 2`. Screenshot `NEW-B1back-4fc3dc0.png`. Control e9aa06f: `bodyChars 0`, `rootChildren 1`, blank page.
- **B2**: `/sign-in?returnUrl=%2Fsubmissions%3Fpage%3D2` → `/submissions?page=2`.
- **B3a**: sign out from the menu on `/submissions`. B signs in → `/questions`. A's email not visible to B.
- **B3b**: tab 1 on `/submissions`. Tab 2 signs A out, then B signs in in tab 2 → `/questions`. Tab 1 went to `/sign-in`. A's email not visible in tab 1 or 2.
- **B4a (skip)**: sign-up → `/onboarding?returnUrl=%2Fsubmissions`. Skipped → `/submissions`. Reload stays on `/submissions`.
- **B4b (finish)**: steps know-band → pick current band → pick target band → "Bắt đầu học" → `/submissions`. Reload stays on `/submissions`.
- **B5a–d**: `//example.com` and `https://example.com`, via sign-up and via `/onboarding?returnUrl=`. Final URL `/questions`, 0 external requests.
- **B6a**: single A held, Back → `/questions`. Return to essay B (`/submit/…`), draft B kept. Notice shown. "Xem kết quả" opened `/submissions/671000000000000000000001`.
- **B6b**: single A held, then Full Test started. Page stayed on `/full-test`. Draft kept. Timer `59:58` → `59:54`, no reset. "Xem kết quả" opened `/submissions/671000000000000000000002` in the same tab.
- **B6c**: Full Test submitted and held, then single essay written. Page stayed on the essay. Draft kept. Notice shown. "Xem kết quả" opened `/full-test/results`.
- **B7a**: single submitted, page stayed, navigated to `/results` by itself.
- **B7b**: Full Test submitted, page stayed, navigated to `/full-test/results` by itself.
- **B7c**: Task 2 failed. "Nộp lại Task 2" held, then the page went to `/full-test/results` by itself.
- **B8**: sign-out while grading. No notice in either window. A's essay text not in either window. Final URL `/questions` for B.

### B9 regression

- qa-c (`--only=B1,B1ctl,B2,B2ctl,B2b,B3,B8`): B1 PASS, B1ctl PASS (control), B2 PASS, B2ctl PASS (control), B2b PASS, B3 PASS, B8 PASS. The qa-c B8 is the old normal-flow check, not brief B8 (brief B8 is `B8-signout-while-grading`).
- qa-cd (`--only=C1,C2,C6a,C6b,D`): C1, C2, C6a, C6b, D all PASS.
- Not in the B9 list and not run here: C3, C4, C5, C7.

## Criteria changes and fixes (stated explicitly)

1. **B6c expectation changed after seeing run 3.** Run 3 expected `/submissions/…`, and it FAILED because the link went to `/full-test/results`. Code `use-full-test-submission.ts` (`prepareHref`) routes to `/full-test/results` while the Full Test is open and essays are unchanged. That is a correct result link. The new expectation accepts `/submissions/<id>` or `/full-test/results`. The run 3 result is kept in `NEW-results-4fc3dc0.before-criteria-change.json`.
2. **B6b timer measurement bug (harness).** Run 1 measured the timer after the link click, so `timerAfter` was null and the check passed vacuously. The timer is now read after release and a 4 s wait, before the click. The result is `59:58` → `59:54`.
3. **B6 held count (harness).** `heldRequests` counted after release and showed 0. It now counts released requests, and `held: true` is the signal.
4. **B7a target (my error).** The first run expected `/submissions/<id>` and FAILED. The code target is `/results` (`use-grading-submission.ts:73`). The expectation was corrected and re-run to PASS. The first FAIL is kept in `NEW-run-7-B7ab.log`.
5. **B7c harness timing.** The first run FAILED because `isVisible()` was checked right after navigation, before the retry button rendered. The alert text did contain "Nộp lại Task 2". The check now waits up to 5 s for the button. The app was not changed. The FAIL is kept in `NEW-run-5-B7c.log`.

## Simulated or limited parts

- **Grading**: the API mock covers `/grading`, `/grading/full-test`, `/grading/jobs/*` and `/writing-questions`. Real AI grading was not run. Held requests were released manually.
- **Submission page 404**: after "Xem kết quả", the link opens `/submissions/671…`, which does not exist in local D1. The page logs 404 errors (`pageErrors 4` in the B6 runs). This is a limit of the mock. What was verified is the link target URL, not the page content.
- **Auth**: local Better Auth with local D1. Google, email, Turnstile and Discord were not tested for real. Safari was not run.

## Not run or not verified

- Safari and other browsers.
- Real Google, email, Turnstile and Discord sign-in.
- Real grading (AI) and real submission data.
- C3, C4, C5, C7 were not in the B9 list and were not re-run on 4fc3dc0.
- The e9aa06f A test (not required by the brief).

## Cleanup

- Servers on 9000 and 9001 stopped (both 4fc3dc0 and e9aa06f).
- Checkouts `/data/projects/qa-4fc3dc0` and `/data/projects/qa-e9aa06f` removed with `git worktree remove --force`. This also removed the `.dev.vars` I had created there.
- `/data/projects/wt-better-auth`: HEAD 4fc3dc0, 0 changes.
