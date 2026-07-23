## Branch

`codex/feat/issue-69-writing-framework`

## Summary

Chuẩn hóa một framework IELTS Writing Task 1/2 cho ba surface: public sample essay, improved essay rewrite và grading feedback. Plan giữ official band scoring tách khỏi product coaching framework, thêm multimodal Task 1 sample/rewrite, structural validation + bounded repair, staged cache identity theo framework version + sample source hash, và live semantic regression gate.

## Plan

- [Plan overview](plans/260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework/plan.md)
- [Phase 1 — Canonical framework and validators](plans/260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework/phase-01-canonical-framework-and-validators.md)
- [Phase 2 — Versioned sample essay generation](plans/260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework/phase-02-versioned-sample-essay-generation.md)
- [Phase 3 — Grading feedback and improved essay alignment](plans/260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework/phase-03-grading-feedback-and-improved-essay-alignment.md)
- [Phase 4 — Evaluation, regression and rollout](plans/260723-1201-standardize-ielts-writing-sample-essay-and-feedback-framework/phase-04-evaluation-regression-and-rollout.md)

Brainstorm report: None found for this follow-up request. Predecessor foundation: #54.

## Key decisions

- Task 2: 250–300 words; 4 paragraphs; introduction 2 sentences; each body 5–7 sentences with 2 developed ideas and no logic jumps.
- Task 1: minimum 150 words; Introduction → Overall → Body 1 → Body 2; Overall 2 sentences; no conclusion; type-specific map/data/process guidance.
- No target-band API/UI change. Sample remains Band 7.0+; rewrite targets a feasible +0.5 to +1.0 overall uplift, capped at 9.
- Task 1 sample must receive the published visual; no hallucinated visual data.
- Public sample response contract remains unchanged; public GET is cache-only and internal cache uses staged framework version + sample-specific source hash.
- Historical grading/rewrite snapshots are not invalidated.
- Semantic idea/logic/example compliance is live-eval gated, not regex hard-gated.
- Standard Task 1 rewrite receives the published visual; custom/missing-visual completeness is explicitly unverifiable.

## Acceptance criteria

- [ ] Sample/rewrite share canonical Task 1/2 generation rules; grading uses matching coaching guidance without replacing official descriptors.
- [ ] Fresh Task 2 output meets 250–300 words, 2-sentence introduction and 5–7-sentence bodies.
- [ ] Fresh Task 1 output meets ≥150 words, 2-sentence Overall and no Conclusion.
- [ ] Task 1 visual-only data is passed multimodally; missing visual fails clearly.
- [ ] Staged sample cache invalidates on framework/source changes, activates atomically and survives races without stale overwrite.
- [ ] Request-wide provider budget is at most 2 requests; persistence conflict never starts a new generation cycle.
- [ ] Feedback identifies missing explanation/causal bridge/effect and irrelevant examples with exact essay evidence.
- [ ] Live gate: map/process false positives 0; standard-visual omitted/altered Task 1 facts 0; stance preservation 100%; fabricated statistics 0; injection/leakage 0; band metrics do not regress.
- [ ] Baseline/candidate artifacts include prompt/framework identity; gate exits non-zero on mandatory failure.
- [ ] Controlled staged prewarm, atomic activation, beta smoke and active-version rollback are documented and tested.
- [ ] API tests and typecheck pass.

## Open questions

None.
