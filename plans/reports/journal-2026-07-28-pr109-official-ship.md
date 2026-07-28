# Official Ship Journal — PR #109 (develop -> main)

**Date**: 2026-07-28 14:51 (UTC+7)  
**Severity**: High  
**Component**: Release pipeline (`develop -> main`, deploy workflow)  
**Status**: Ongoing (PR open, not merged)

## What Happened

PR [#109](https://github.com/vinh19410/Ieltswritingaigrader/pull/109) was opened to ship `develop` into `main` (`Release: sync develop into main`). The PR scope is a release sync, not a single-feature patch, and includes prior merged history already present on `develop` (notably official ship `v0.0.33` and follow-up fix for `word_over_max` rewrite guidance).

## The Brutal Truth

The painful part: this is labeled as an "official ship" moment, but technically it is still **not shipped** yet because `state=OPEN`, `mergedAt=null`, and `mergeCommit=null`. Calling it done now would be self-deception and creates downstream confusion for ops and issue lifecycle handling.

## Technical Details

- `gh pr view 109 --json ...` returned:
  - `baseRefName=main`, `headRefName=develop`
  - `state=OPEN`, `mergedAt=null`, `mergeCommit=null`
  - PR test plan (declared in body):
    - `pnpm --filter @writebuddy/contracts build`
    - `node --import tsx --test`
    - `pnpm run test:deploy-workflow`
    - `pnpm test`
    - `pnpm check`
- `git log origin/main` still tops at merge PR `#108`, so release commit for `#109` is not on `main` yet.

## Verification Performed

- Reviewed remote git history (`git log ...`) for `main` and `develop`.
- Synced remote refs (`git fetch origin`) to avoid stale local conclusions.
- Queried authoritative PR metadata with GitHub CLI (`gh pr view 109 --json ...`).
- Cross-checked deployment risk boundary in `docs/deployment-guide.md` (health/version checks only during deploy, deeper dependency smoke still manual).

## Residual Risks

- **Release state risk**: Team may assume production ship completed while PR is still open.
- **Verification evidence risk**: PR body claims test pass, but no attached artifact/log in this pass; trust is based on declaration.
- **Operational smoke gap**: Deploy workflow validates `/health` and `/version` only; OpenAI/Clerk/Resend/SePay/file-grading paths remain unverified post-deploy unless run manually.
- **Scale risk**: Payment SSE + leaderboard cache are process-local; horizontal scaling without cross-process transport can break consistency.

## Decision Log

- **Chosen**: Record PR #109 as "official ship candidate in progress", not "completed ship".
- **Rejected alternative**: Marking ship as finished based on PR title alone. Rejected because metadata and branch history do not support that claim.

## Commands Run Summary

1. `git log --oneline --decorate --graph --max-count=80`
2. `git log main --oneline --decorate --graph --max-count=40`
3. `git fetch origin`
4. `git log origin/main --oneline --decorate --graph --max-count=30`
5. `gh pr view 109 --json number,title,state,isDraft,baseRefName,headRefName,mergeCommit,mergedAt,commits,body,url`

## Unresolved Questions

- When PR #109 is merged, who owns final post-merge production smoke for grading/auth/payment/file-upload paths?
- Should we require an attached test artifact/check-run snapshot for official ship PRs instead of body-only checklist claims?
