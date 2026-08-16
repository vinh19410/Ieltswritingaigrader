# Execution Records — cook 2026-08-15/16 (vibe pipeline, issue #197)

## Descriptor source decision (Phase 1 step 0)

- Primary canonical fetched and parsed: https://ielts.org/cdn/Guides/ielts-writing-band-descriptors.pdf ("Updated May 2023", 9 pages). No fallback needed.
- Result: the PDF matches the May-2023 variant (researcher table), NOT the old variant that matched the pre-change code. All anchors follow the canonical PDF verbatim.
- Two plan-drafted anchors used old-variant wording and were corrected to canonical verbatim before implementation:
  - `WEAK_OVERVIEW` → Band 7: "It presents a clear overview, the data are appropriately categorised, and main trends or differences are identified"
  - `UNDERDEVELOPED_IDEA` (Phase 2) → Band 6: "Main ideas are relevant, but some may be insufficiently developed"
- Three legacy TA anchors re-aligned (Phase 3): `MISSING_OVERVIEW` → Band 6 "A relevant overview is attempted"; `NO_KEY_FEATURE` → Band 6 "Key features which are selected are covered and adequately highlighted"; `DATA_INACCURACY` → Band 5 "The inclusion of irrelevant, inappropriate or inaccurate material in key areas detracts from the task achievement".
- CC/LR/GRA descriptor blocks byte-untouched (git diff verified by tester and reviewer).

## Prompt length (Phase 3 step 9)

| Prompt | Before (chars) | After (chars) | Delta |
|---|---|---|---|
| Task 1 system | 28,411 | 33,761 | +5,350 (+18.8%) |
| Task 2 system | 28,376 | 33,907 | +5,531 (+19.5%) |

Well under the 2x guard. Growth sources: canonical TA/TR descriptor blocks, evidence-keyed cap table + boundary/linking rules, norm+gate, per-task taxonomy block (Task 2), TA/TR sweeps.

## Verification snapshot at review time

- API suite 835/835 pass (174 suites); grading-evals 85+ new tests included.
- Root typecheck 5/5 workspaces; root build 4/4 tasks.
- Rewrite prompt snapshot `grading-rewrite-prompt-builder.task2-prompt-snapshot.json` unchanged.
- Code review (code-reviewer subagent): APPROVE, 0 Critical/High; 1 Medium + 5 Low all fixed before ship.
  - Medium: detection FP-guard counted critical/major taskResponse errors on untagged LOW-band legacy cases as fabrication → tightened to gold band ≥ 7 (`FP_GUARD_MIN_TASK_BAND`).
  - Low fixes: shadow report user-facing-failure definition line; task2 JSON template criterion placeholder disambiguated; fixtures-sync test imports `TAXONOMY_VOCABULARY`; taxonomy sync-test comment pointer.

## Outstanding (operator)

- A/B before/after run (needs OPENAI key): commands in phase-04 step 6 (score runs per run-file, two report subdirs, absolute report-dir). Metrics NOT marked pass until measured.
- Post-merge: baseline re-stamp (order: A/B pass → re-stamp → gate), 24h ai_usage_log monitoring with abort thresholds (phase-04 step 8).
