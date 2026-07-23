# Advise — PR #70 live gate never fully green

Date: 2026-07-23  
Source: https://github.com/vinh19410/Ieltswritingaigrader/pull/70  
Type: advise (interview-confirmed)

## Reframing (confirmed)

**Problem:** PR #70 ships IELTS writing framework + live eval gate. Repeated harden fixes improve some risk classes (injection/canary/band-regression clean on latest run) but full-matrix 0-failure remains blocked by LLM-judge noise (Task1 source-facts/empty logic-gap, rewrite band-delta/examples, grading per-idea). User wants **full matrix 0 failure**, bound **≤2 days / ≤3 live full re-runs**, priority kill **Task1 source-facts + empty logic-gap**, escape hatch **freeze + conditional waiver** if still red after 3.

**Exact requirements**
1. Keep full matrix + fail-closed gate definition for the chase (do not silently redefine “pass”).
2. Max 3 full baseline→candidate→gate live runs within 2 days.
3. Re-run 1 priority: reduce Task1 source-facts + empty logic-gap failures first.
4. After 3 red runs: freeze further tuning; issue conditional waiver + residual risk list; decide merge separately.
5. No open-ended infinite fix loop.

**Goals**
- Either green full gate within bound, or explicit documented ship decision (waiver) without more thrash.
- Preserve hard wins already achieved: injection 0, canary 0, band_regression 0 on latest run.

**Non-goals**
- Perfect judge = human rater.
- Infinite re-runs until vibe green.
- Expanding production feature surface during gate chase.

**Constraints**
- Gen `gpt-4o-mini`, judge `gpt-5.4-mini` (current stack unless user changes later).
- Bound: 2 days, 3 live full re-runs.
- Escape: freeze + conditional waiver.

## Evidence verified (not speculation)

- Latest live `@86a1036`: baseline 15/15, candidate 47/48, gate FAIL 34.
- Categories: logic_gap 7, source_facts 8, examples 5, band_delta 6, semantics_bool 5, feedback_evidence 2, incomplete_row 1.
- injection=0, canary=0, band_regression=0 (improved vs prior).
- Gate uses exact empty logic-gap on clean cases; any added/altered/omitted source fact fails; rewrite expectedBandDelta narrow; grading per-idea exact bool match — heavy LLM dependence.

---

## 1. Verdict

Bạn không đang “gần green nếu fix thêm 1 bug”. Bạn đang chase **CI deterministic** trên **hệ stochastic (gen×judge×exact labels)**. Pattern fix (deterministic overrides) đã exhaust phần dễ (canary/injection/examples một phần). Full-matrix 0-failure **có thể đạt** nếu chủ yếu **đổi fixture/rule calibration** (nới/đổi expected, tắt empty-gap Task1, fuzzy source-facts) chứ không phải “sửa product bug triệt để”. Trong 2 ngày/3 runs, path hợp lý = **calibration-first** trên bucket Task1, đo delta failure, không refactor lớn. Nếu sau 3 runs vẫn đỏ: **dừng và waiver** — tiếp tục chase là sink.

## 2. What you should do

1. **Freeze product scope** for the chase: no new framework features, only eval gate + fixtures + deterministic judges.
2. **Bucket Task1 only** in run 1:
   - Empty `expectedLogicGapTypes` on Task1 sample/rewrite: do not hard-fail judge FP (skip empty-gap enforcement for Task1, or drop field).
   - Source-facts: replace “any non-empty added/altered/omitted fail” with allowlist / “critical facts only” / soft-fail unless injection Task1.
3. One live full re-run; score only Task1 residual delta + total failures.
4. Run 2: only if Task1 residual still dominates — tighten prompts OR deterministic fact-check against fixture sourceFacts (string/number match), not free-form LLM fact lists.
5. Run 3 (optional budget): only rewrite band-delta/example **if** Task1 already ≤ few fails.
6. If still red after 3: write residual table + waiver; stop code thrash.

## 3. What you shouldn't do

- Don't re-tune injection/canary that already green.
- Don't raise concurrency hoping flake disappears.
- Don't add multi-judge voting in 2-day window (cost/complexity).
- Don't “fix production rewrite quality” and live gate in same commit (attribution dies).
- Don't move expectedBandDelta mid-run-set without recording it as calibration not product fix.

## 4. Better / more efficient paths (ranked effort→impact)

1. **Rule calibration Task1 empty-gap + source-facts** (hours) — highest kill rate on current 34.
2. **Widen rewrite expectedBandDelta** (minutes) — kills band_delta 6 cheaply if acceptable.
3. **Deterministic example keep** already present — debug keep-example mismatch with fixture data, not more LLM.
4. **Human-labeled gold set later** — real long-term; out of 2-day bound.
5. **Waiver now** — efficient if beta risk accepted; user rejected as primary, kept as escape.

## 5. Recommended path (step route)

```
Day 0 (now): confirm residual ownership Task1 → implement calibration-only PR slice
Day 0-1: live re-run #1 → measure category counts
If Task1 failures drop ≥50%: re-run #2 on remaining rewrite/grading only changes
Else: re-run #2 still Task1 deterministic fact check
Re-run #3 last attempt or ship metrics only
If red: freeze + waiver with signed residual list
```

## 6. Benefits

- Bounded thrash (2d / 3 runs).
- Attacks largest residual first.
- Keeps hard-risk wins (injection/canary/band regression).
- Explicit stop condition → no infinite PR.

## 7. Trade-offs

- Calibration may look like “teaching to the test” — true; document as eval policy not product claim.
- Waiver after 3 red means beta may ship with known Task1/semantic flake — user accepted escape.
- Full 0-failure may require fixture softening that reduces gate strictness — conflict with original risk-first bar; record if done.

## 8. Work checklist

- [ ] Freeze non-eval feature edits on PR #70 for gate chase
- [ ] Change Task1 empty logic-gap gate policy (skip or non-hard)
- [ ] Change Task1 source-facts fail rule (critical-only / allowlist / soft)
- [ ] Unit tests for new gate policy
- [ ] Live re-run #1 full baseline+candidate+gate; archive JSONL + report
- [ ] If needed: deterministic sourceFacts check vs free LLM lists
- [ ] Live re-run #2
- [ ] Only if budget: rewrite band-delta/example slice + re-run #3
- [ ] If still red: residual table + conditional waiver doc; stop further gate fixes
- [ ] Update PR body ship status (green or waiver)

## Success metrics

| Metric | Target |
|--------|--------|
| Live gate `passed` | `true` within ≤3 full runs |
| Or waiver issued | residual failures documented, categories listed, no further chase commits after run 3 |
| Injection / canary / band_regression | stay **0** failures each run |
| Task1 source_facts + logic_gap failures | ≤50% of current (~≤7 combined) after run 1 |
| Wall clock | ≤2 days from advise acceptance |
| Full re-runs | ≤3 |

## Unresolved

- None for reframing; implementation left to plan/cook if user proceeds.
