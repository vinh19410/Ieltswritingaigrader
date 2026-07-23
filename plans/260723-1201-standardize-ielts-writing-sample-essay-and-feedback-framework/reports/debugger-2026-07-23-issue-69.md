# Final failure-path re-audit — issue #69

Date: 2026-07-23  
Status: **DONE**  
Scope: post-review blocker closure; source verified by tests.

## Summary

- Reviewer C1/I1–I4 fixed.
- No concrete runtime/eval/deploy regression found after fixes.
- Local deterministic gates green; live semantic/band gate remains external blocker because `OPENAI_API_KEY` absent.

## Blocker closure

| Finding | Resolution | Evidence |
|---|---|---|
| Invalid remote visual fixtures | Checked-in synthetic PNGs; safe relative-path, 5 MiB, PNG magic checks; hydrated as data URLs | `load-grading-eval-cases.test.ts` |
| Semantic gate too narrow | Added distinct ideas, per-idea support, six logic-gap types, feedback evidence, explicit example count; 16-case matrix includes Task 1 visual modes and Task 2 controls | `writing-framework-metrics.test.ts`, fixture loader |
| Baseline/prompt identity fail-open | Prompt hash excludes repeat canary; rows pin framework/generation/judge config and baseline artifact SHA; exact model/repeat matrix + MAE/accuracy/swing comparison | `call-grading-model.test.ts`, `call-writing-framework-model.test.ts`, gate tests |
| Stale rollback history | Legacy → v2 activation clears stale previous pointer; rollback clears active + previous | `sample-essay-framework.service.test.ts` |
| Task 1 rewrite visual revision mismatch | Published task/type/prompt must match saved submission; mismatch becomes `unverifiable`, no image/source hash | `grading-rewrite.service.test.ts` |
| Judge answer-key leakage/self-judging | Judge input excludes expected verdicts; live framework run requires `--judge-model` distinct from all generation models | `call-writing-framework-model.test.ts`, `run-grading-eval.test.ts` |
| Failed baseline rows accepted | Baseline matrix now fails closed unless every row parsed, passed schema validation, and contains grading output | `writing-framework-metrics.test.ts` |
| Visual-only Task 1 revision drift | Submission snapshots `questionSourceHash` across task/type/prompt/image URL; rewrite requires exact current-source match | `grading-result-persistence.spec.ts`, `grading-rewrite.service.test.ts` |
| Mutable same-URL visual / provider TOCTOU | Snapshot and rewrite hash bounded visual bytes; rewrite sends those exact bytes as a data URL; canonical URL remains stable across signed redirects | `question-visual-content-identity.test.ts`, `grading-rewrite.service.test.ts` |
| Stale/copied/wrong-config baseline | One-shot baseline command requires fresh output and clean expected-commit worktree, invokes its runner, stamps commit/tree/case-set/generation/provider provenance, and gate compares candidate config | `stamp-writing-framework-baseline.test.ts`, `writing-framework-metrics.test.ts` |

## Preserved safety boundaries

- Public sample GET cache-only; no provider/write on request path.
- Initial + one repair; max two generation provider requests.
- Persistence conflict rereads winner; no second provider cycle.
- Paid quota preserved after provider starts; critical telemetry awaited.
- Framework rollback must succeed before binary rollback.

## Fresh evidence

| Gate | Result |
|---|---|
| API tests | 229/229 pass |
| Web tests | 111/111 pass |
| Eval tests | 41/41 pass |
| Grading tests | 117/117 pass |
| Workspace typecheck | 5/5 tasks pass |
| Workspace check | 8/8 tasks pass |
| Workspace build | 4/4 tasks pass |
| Deploy validator | pass |
| `git diff --check` | pass |
| Framework dry-run | 16 cases × 3 repeats = 48 rows; generation `gpt-4o-mini`, judge `gpt-5.4-mini` |

## Remaining blocker

- Live baseline + candidate semantic run chưa thực hiện. Cần approved `OPENAI_API_KEY`; candidate gate phải dùng baseline JSONL từ exact `develop` commit.
- Unit/dry-run không thay live semantic proof. Không merge nếu chưa có live pass hoặc waiver rõ từ user.

## Unresolved questions

- None for code/failure-path audit.
