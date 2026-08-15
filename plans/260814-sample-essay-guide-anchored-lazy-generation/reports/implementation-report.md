# Report: Sample essay guide-anchored lazy generation

Date: 2026-08-14
Status: DONE

## What shipped
- Lazy on-demand sample essay: GET `/writing-questions/:id/sample-essay` serves the entry cached under `IELTS_WRITING_FRAMEWORK_VERSION` (bumped to `2026-08-14-v2`); missing/stale entry triggers one deduplicated generation run, then persists for later reads. Legacy pre-framework essay remains a fallback when generation fails.
- Guide anchoring: generation ensures cached writing guide + collocation suggestions exist first (both services self-cache), then the prompt requires Task 2 essays to develop exactly the guide's two body ideas and use ≥6 listed collocations (≥4 for Task 1); validation floors at 3 verbatim phrases with one repair before failing.
- Invalidation: `createSampleSourceHash` now digests the guide + collocation caches, so regenerating either surface regenerates the essay. Version bump in code = new cache key; rollback = redeploy (old entries untouched).
- Removed activation machinery: `sample-essay-framework-config.ts` deleted; `--activate`/`--rollback` CLI flags dropped; prewarm CLI remains an optional warm-cache tool with per-question failure isolation and `failures` list in the summary.
- Docs: deployment-guide rollout section rewritten for lazy/version-keyed flow; deploy runbook mentions updated.

## Evidence
- `npx tsc --noEmit` clean; full api suite 766/766 pass (includes 12 new/updated tests across sample-essay service, framework service, prompt builder, source identity).
- Live smoke (local API + dev DB): question `6a16a00148e1713b2ca37806` — first access 200 in 11.8s with anchored essay; second access 200 in 0.05s from cache; DB entry under `2026-08-14-v2`; 18/30 offered collocations used verbatim; essay body paragraphs follow the guide's Vietnamese topic sentences.

## Notes / follow-ups
- GUIDE_SCHEMA_VERSION was already `2026-08-14-v2` from PR #191, so guides regenerated lazily too on first access (expected, by design).
- First access can stack guide (~14s) + collocations (~6s) + essay (~15-30s) when all three are cold; frontend sample toggle already uses `retry: false`.
- Production needs this code deployed before the same lazy behavior applies there (user handles prod ops per decision).
