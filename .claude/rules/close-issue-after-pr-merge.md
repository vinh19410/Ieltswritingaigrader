# Close Issue After Eligible PR Merge

Use this rule whenever a GitHub PR linked to an issue is merged (vibe `--ship`, `review-pr --merge`, `ak:git merge-pr`, or a manual merge in this session).

## Rule

After a successful merge, **close the source issue when eligible**. Do not leave the issue open just because GitHub did not auto-close it.

## Why GitHub often leaves it open

`Closes #N` / `Fixes #N` / `Resolves #N` in the PR body auto-closes the issue **only** when the PR merges into the repository **default** branch (`main`/`master`). Merges into `develop`, `beta`, or `dev` do **not** auto-close — close explicitly with `gh issue close`.

## Eligible to close

All of:

1. PR state is `MERGED` and linked to the issue (`Closes`/`Fixes`/`Resolves`, or the issue is the vibe/ship source).
2. Acceptance criteria for **this** issue are met.
3. Issue is not an epic/umbrella that still tracks remaining open work.
4. User did not ask to keep the issue open.

## When by ship mode

| Mode | Close after |
|------|-------------|
| `--ship --beta` or `--ship` (official) | That stage's PR merge (+ CI green, or documented no target CI + local verify) |
| `--both` | **Stable** stage merge only — do not close after beta-only |
| No `--ship` (PR not merged) | Do not close |

## Actions

```bash
gh issue view <n> --json state -q .state
# if OPEN and eligible:
gh issue close <n> --comment "Closed: PR <url> merged into <base>. Acceptance criteria met."
```

If not eligible, leave open and state the reason in the completion report.

## Report

Always include: `Issue: closed | left-open (<reason>)`.
