# Provenance fail-closed fixes — issue #69

Date: 2026-07-23  
Status: DONE  
Scope: ship-blocker findings on baseline/candidate provenance

## Findings (verified on source)

1. **Self-declared config hash** — stamper wrote `sourceProviderConfigHash` / `sourceRunConfigHash` from CLI without requiring runner-written `providerConfigHash` / `generationConfigHash` to match. Gate trusted only `source*` fields.
2. **Self-baseline** — gate had baseline commit only; candidate had no commit/tree identity, so a run could compare against the same HEAD.
3. **Post-run TOCTOU** — HEAD/status/tree checked only before provider run; stamp used pre-run values without re-check.

## Fixes

| Finding | Change |
|---|---|
| Config hash | Stamp rejects rows unless runner hashes match CLI provider + generation limits. Gate re-checks the same binding. |
| Self-baseline | Candidate framework runs pin `candidateCommit` / `candidateTreeHash`. Gate fails when either equals baseline. |
| TOCTOU | Stamp re-verifies clean exact commit/tree after provider run before writing provenance. |

## Tests

- `stamp-writing-framework-baseline.test.ts`: happy path + forged runner hashes + dirty mid-run
- `writing-framework-metrics.test.ts`: runner/source mismatch + self-baseline commit/tree
- Full grading-evals suite: **45/45**

## Gates re-run after fix

- typecheck: pass
- check: pass
- build: pass
- `git diff --check`: pass
- secret scan on changed/untracked (high-confidence patterns): 0 hits

## Remaining external blocker

- Live provider-backed baseline/candidate semantic eval still requires `OPENAI_API_KEY`.
- Do not merge until live gate passes or user gives an explicit waiver.

Status: DONE  
Summary: Three provenance ship-blockers closed fail-closed with unit repros; deterministic gates green.  
Concerns/Blockers: live semantic eval still external.
