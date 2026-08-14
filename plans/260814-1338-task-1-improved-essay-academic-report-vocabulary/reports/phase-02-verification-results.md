# Phase 2 Verification Results — Task 1 academic report vocabulary (prompt builder)

- Worktree: `worktrees/Ieltswritingaigrader-188-task1-academic-report-vocabulary`
- Changed file: `apps/api/src/grading/grading-rewrite-prompt-builder.ts` (+ tests + snapshot fixture)
- Date run: 2026-08-14
- Mode: QA verification only — no code modified

## Ladder summary

| Step | Command | Exit | Verdict |
|---|---|---|---|
| 0 | `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts` | 0 | PASS |
| 1 | `pnpm --filter @writebuddy/api test:grading` | 0 | PASS |
| 2 | `pnpm --filter @writebuddy/api test` | 0 | PASS |
| 3 | `pnpm --filter @writebuddy/api typecheck` | 2 | **FAIL** |
| 4 | root `pnpm run typecheck` | 1 | **FAIL** (same root cause as step 3) |

**Overall: BLOCKED at typecheck.** Runtime behavior fully green; typecheck red.

## Step 0 — focused file test

Command: `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts`

Exit status: 0

Key output:

```
ℹ tests 30
ℹ suites 9
ℹ pass 30
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ duration_ms 116.343917
```

Notable green gates (Task 2 byte-identity + new Task 1 variants):
- `keeps the Task 2 base prompt byte-identical to the pre-change capture`
- `keeps the Task 2 collocation-repair prompt byte-identical to the pre-change capture`
- `keeps the Task 2 framework-repair prompt byte-identical to the pre-change capture`
- `keeps the Task 2 alignment prompt byte-identical to the pre-change capture`
- `keeps Task 2 prompts free of every new Task 1 guidance marker`
- All 8 `Task 1 academic report vocabulary guidance` subtests pass

## Step 1 — grading suite

Command: `pnpm --filter @writebuddy/api test:grading`

Exit status: 0

Key output:

```
ℹ tests 289
ℹ suites 53
ℹ pass 289
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ duration_ms 2456.039041
```

## Step 2 — full api suite

Command: `pnpm --filter @writebuddy/api test`

Exit status: 0

Key output:

```
ℹ tests 735
ℹ suites 161
ℹ pass 735
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ duration_ms 8890.337167
```

Duration ~8.9s — no slow-test concerns.

## Step 3 — api typecheck: FAIL

Command: `pnpm --filter @writebuddy/api typecheck`

Exit status: 2

Verbatim output (complete, not truncated — this is the whole failure):

```
$ tsc --noEmit
src/grading/grading-rewrite-prompt-builder.test.ts(394,89): error TS1343: The 'import.meta' meta-property is only allowed when the '--module' option is 'es2020', 'es2022', 'esnext', 'system', 'node16', 'node18', 'node20', or 'nodenext'.
/Users/vinhtran/Documents/project/personal/worktrees/Ieltswritingaigrader-188-task1-academic-report-vocabulary/apps/api:
[ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL] @writebuddy/api@0.0.40 typecheck: `tsc --noEmit`
Exit status 2
```

Single error, no cascade. Not retried (per protocol; deterministic compile error).

### Diagnosis (read-only, no fix applied)

- `apps/api/tsconfig.json` line 3: `"module": "commonjs"` — `import.meta` not allowed under this setting.
- `apps/api/src/grading/grading-rewrite-prompt-builder.test.ts:394`:
  `readFileSync(new URL('./grading-rewrite-prompt-builder.task2-prompt-snapshot.json', import.meta.url), 'utf8')`
- This is the ONLY `import.meta` usage in `apps/api/src` (grep-verified).
- Runtime passes because `tsx` transpiles `import.meta` transparently; only `tsc --noEmit` rejects it.
- Repo precedent: the other fixture-reading test resolves paths CommonJS-style —
  `src/writing-question-importer/parse-writing-question-import-file.test.ts:21`:
  `join(__dirname, '__fixtures__', 'youpass-writing-sample.json')`.
- Suggested fix (NOT applied — outside this task's file ownership): replace `import.meta.url`
  with the existing `join(__dirname, ...)` pattern at line 394.

## Step 4 — root typecheck: FAIL (propagated)

Command: `pnpm run typecheck` (repo root)

Exit status: 1

Key output:

```
@writebuddy/api:typecheck: $ tsc --noEmit
@writebuddy/api:typecheck: src/grading/grading-rewrite-prompt-builder.test.ts(394,89): error TS1343: The 'import.meta' meta-property is only allowed when the '--module' option is 'es2020', 'es2022', 'esnext', 'system', 'node16', 'node18', 'node20', or 'nodenext'.
@writebuddy/api:typecheck: [ELIFECYCLE] Command failed with exit code 1.
 ERROR  @writebuddy/api#typecheck: command (...) pnpm run typecheck exited (1)

 Tasks:    4 successful, 5 total
Cached:    4 cached, 5 total
Failed:    @writebuddy/api#typecheck
```

All 4 other workspace tasks successful. Failure is 100% attributable to the step-3 error — no independent root-level failures.

## Focused-file note (required append)

Focused run `cd apps/api && node --import tsx --test src/grading/grading-rewrite-prompt-builder.test.ts`
(ladder step 0) **still passes**: 30/30 tests green, exit 0 — including all four Task 2
byte-identity gates and the Task-2-free-of-Task-1-markers gate.

## Verdict per acceptance criterion

1. `test:grading` green — MET
2. full api `test` green — MET
3. api `typecheck` green — **NOT MET** (TS1343, test file line 394)
4. root `typecheck` green — **NOT MET** (same error propagated)

## Post-fix re-run (implementer applied the suggested 1-line fix)

Fix applied: `grading-rewrite-prompt-builder.test.ts` snapshot loader now uses
`join(__dirname, 'grading-rewrite-prompt-builder.task2-prompt-snapshot.json')` (repo
CommonJS pattern, matching `parse-writing-question-import-file.test.ts:21`) instead of
`new URL(..., import.meta.url)`.

| Step | Command | Exit | Verdict |
|---|---|---|---|
| 0 | focused file test | 0 | PASS — 30/30 |
| 3 | `pnpm --filter @writebuddy/api typecheck` | 0 | **PASS** |
| 4 | root `pnpm run typecheck` | 0 | **PASS** — 5/5 tasks successful |
| 2 | `pnpm --filter @writebuddy/api test` (re-confirm after edit) | 0 | PASS — 735/735 |

Final verdict: all 4 acceptance criteria MET.

## Optional behavioral eval — skipped (documented per plan)

`pnpm --filter @writebuddy/api eval:writing-framework` requires an LLM API key; the worktree
`.env` carries only the `.env.example` template (no LLM key names present). Recorded as a
best-effort skip per phase-02 step 6 — prompt-string assertions + Task 2 byte-identity gates
remain the merge gate. Follow-up suggestion for post-deploy: watch `collocation_mismatch`
failureCode volume for Task 1 rewrites (ai_usage_logs) against pre-deploy baseline.

## Unresolved questions

- None.
