# Code Review Summary — Issue #69 (final scoped re-review)

Date: 2026-07-23  
Mode: `ak:code-review --pending`, provenance/provider + visual-timeout scope only  
Base: `origin/develop` = `64566e3b3aa6f8cefd5d0c225ec2a370979ba7c5`  
Scope: newest eval baseline provenance/provider changes and total visual fetch timeout

## Overall Assessment

**Code verdict: PASS — 0 Critical, 0 Important. Score: 9.5/10.**

The previous baseline-substitution blocker is closed. Baseline orchestration now requires a fresh output path, independently supplied expected commit, clean exact-commit source worktree, explicit provider endpoint, and invokes that worktree's `run-grading-eval.ts` entrypoint directly. It stamps commit/tree/case-set/max-attempts/max-tokens/provider/run-config identity; the gate requires the expected baseline SHA and compares candidate provider plus grading-generation config.

**External rollout verdict: BLOCKED independently.** `OPENAI_API_KEY` is absent, so paid provider-backed semantic/regression evidence is still unavailable. This is not a code-review finding.

## Critical Issues

None found.

## Important Issues

None found.

## Verified Fixed

### Baseline artifact provenance and command usability

- `stamp-writing-framework-baseline.ts:35-74` parses an independently provided target SHA/provider URL, rejects pre-existing output, verifies exact HEAD and clean source worktree, derives target tree/max-token identity, then runs before stamping.
- `stamp-writing-framework-baseline.ts:164-181` runs `pnpm exec tsx src/grading-evals/run-grading-eval.ts` from the target worktree's `apps/api`; it no longer inherits an old target package script's mandatory `.env` wrapper.
- The child environment overwrites `OPENAI_BASE_URL` with the normalized explicit `--provider-base-url`; source-runner model/repeat/max-attempt/output inputs are explicit.
- `docs/deployment-guide.md:192-225` selects `EXPECTED_BASELINE_COMMIT` outside the baseline worktree, uses one fresh timestamped `BASELINE_PATH`, one explicit provider URL, and reuses the same SHA/path/provider for baseline, candidate, and gate.
- The old arbitrary-prebuilt-artifact path is gone from the executable command. The remaining injectable runner exists only as a unit-test seam; production default owns source-runner execution.

### Provider, grading config, and artifact binding

- Framework live candidate runs fail without explicit `--provider-base-url`; CLI value wins over ambient `OPENAI_BASE_URL`.
- Baseline rows carry one normalized provider hash and run-config hash. Candidate rows carry provider/generation/judge hashes.
- `writing-framework-run-identity.ts:35-81` validates baseline commit, tree, case set, max attempts, max completion tokens, provider config, and recomputed run config.
- `writing-framework-run-identity.ts:130-189` requires candidate artifact-hash equality, stable prompt/config hashes, matching baseline provider, and matching grading-generation config.
- Exact baseline/candidate matrices, successful baseline parsing, normal generation/judge finish reasons, and grading regression metrics remain fail-closed.

### Visual byte identity and total timeout

- `question-visual-content-identity.ts:30-82` creates one abort controller/timer before the redirect loop, so DNS/fetch/redirect/body reading share one five-second budget.
- Every redirect is host-policy revalidated; rejected redirect/non-2xx/non-image/oversized bodies are cancelled.
- `question-visual-content-identity.ts:71-75` hashes the bounded response bytes and sends those exact bytes as a data URL, avoiding URL re-fetch drift at model call time.
- Fresh two-hop repro used two simulated three-second network waits: second request aborted at `5002 ms`, confirming timeout is total rather than per redirect.

## Edge Cases / Side Effects Checked

- Wrong/dirty source commit, reused output path, missing explicit provider endpoint, provider mismatch, grading-config mismatch, baseline artifact edit, incomplete/duplicate/unexpected matrix, and non-stop results fail before a passing gate.
- Ambient provider env cannot silently replace the baseline CLI selection; candidate client and hash also use CLI provider first.
- Existing/older grading JSONL rows remain schema-readable because new provenance/config fields are optional at parse time, then mandatory at the framework gate.
- Direct target entrypoint avoids compatibility dependence on historical package-script env-file flags.
- Visual timeout spans redirects and body consumption; byte cap remains 5 MiB.

## Verification

- Fresh API typecheck: pass.
- Fresh grading-eval tests: `41/41` pass.
- Fresh visual identity tests: `5/5` pass.
- Fresh total-timeout repro: abort at `5002 ms` across two redirect-stage waits.
- Fresh scoped `git diff --check origin/develop`: pass.
- Controller integration evidence after latest changes: API `229/229`, grading `117/117`, web `111/111`; workspace typecheck/check/build/deploy/dry-run/diff gates pass.
- Live semantic/regression eval: not run; `OPENAI_API_KEY` absent.

## Plan Follow-up

- Baseline artifact provenance/provider/config closure: complete.
- Exact source-runner command usability: complete.
- Total visual fetch timeout and exact-byte model input: complete.
- Phase 4 live rollout remains open until paid eval passes or receives explicit waiver.

## Unresolved Questions

- Who authorizes/provides credentials for the paid live baseline and candidate run, or approves an explicit signed waiver?

Status: DONE  
Summary: PASS with 0 Critical/Important; baseline substitution/provider/config and total visual-timeout concerns are closed.  
Concerns/Blockers: external `OPENAI_API_KEY` missing, so live semantic/regression rollout evidence remains unavailable.
