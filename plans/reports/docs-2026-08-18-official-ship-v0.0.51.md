# Docs — official ship v0.0.51 (develop → main)

Date: 2026-08-18
Scope: evergreen docs sync for Task 2 sentence-corrections display suppression (issue #232)
Branch: `develop` @ `e0e9e93` (+ uncommitted version bump `0.0.50` → `0.0.51` in root `package.json`, made by the ship orchestrator)
No product code. No commit. Docs-only diffs + this report.

## Evidence checked

- Version: root `package.json` = `0.0.51` (uncommitted working-tree bump on `develop`)
- Issue #232: title "Task 2: ẩn bảng sửa câu (sentence corrections) khỏi result UI"; proposal matches shipped behavior; code-review checkbox unticked but reviewer report passed
- Commits: `bea4a4d` (feat, GradingResults.tsx only), `e0e9e93` (guard test + comment trim), `ef619df` (architecture sentence + feature journal)
- Gate verified at HEAD: `apps/web/src/app/components/GradingResults.tsx:203-205` — `{question?.task !== "task2" && (<GradingSentenceCorrectionsSection .../>)}`, fail-open; adjacent `paragraphFeedback` gate uses the same idiom (`:214`)
- Single render site verified by grep: `GradingSentenceCorrectionsSection` defined in `grading-sentence-corrections-section.tsx:50`, rendered only at `GradingResults.tsx:204` (plus import + guard-test references); no other renderer mentions `sentenceCorrections` in `apps/web`
- Guard test at HEAD: `apps/web/test/grading-results-paragraph-feedback.test.tsx:69` asserts adjacency of the gate and the section element
- Data flow: `sentenceCorrections` still generated/persisted and fed into the rewrite (`grading-rewrite.service.ts:118`, reviewer-verified); Task 1 strips the field (`grading-response-validation.ts:219-230`), so unknown/missing question context is the only real fail-open case
- Validation at HEAD (this session): focused guard file 5/5; web suite 203/203; typecheck 5/5. Ship-window totals at `c1445d8` (tester report): web 202 + contracts 120 + api 1037 = 1359, typecheck 5/5; `e0e9e93` is web-only and added 1 web test (202 → 203)
- Review verdict: 0 critical / 4 informational; informational #2 (guard gap) and #3 (comment accuracy) fixed in `e0e9e93`; #1 = admin/shared-view product-intent caveat, #4 = accepted idiom note
- Architecture sentence from `ef619df` read in context (`docs/system-architecture.md:66`): follows the Task 2 `paragraphFeedback` sentence, states display suppression + persisted data feeding the rewrite — matches verified behavior; reviewer also confirmed docs accuracy

## Authority surfaces

| Surface | Action |
| --- | --- |
| `docs/project-changelog.md` | Added official **Released v0.0.51** block (released line, validation line, detail bullet, version-bump line) above the v0.0.50 block under `## 2026-08-18` |
| `docs/project-roadmap.md` | Status line current-release token `v0.0.50` → `v0.0.51` only. No shipped block added: the roadmap does not track this UI item, and the v0.0.37 bullet's "full lists remain stored + UI-rendered" sits inside a dated **Shipped in v0.0.37** history block (release-scoped, left as history) |
| `docs/system-architecture.md` | Verified only — `ef619df` sentence reads correctly in context; no duplicate added, no v0.0.51 overview entry (per task scope) |
| `docs/codebase-summary.md` | Skipped — zero mentions of `sentenceCorrections`/`logicAnalysis` result sections; the `GradingResults.tsx` row enumerates other sections and never claims the sentence-corrections table renders, so nothing is stale. The top snapshot entry is a dated v0.0.50 release record, which stays true |
| `docs/deployment-guide.md` / `design-guidelines.md` | Untouched — web-only change, no deploy/env/UI-contract change to own |

## Claims (evidence class)

- Released v0.0.51 covers issue #232 — **current evidence** (commits `bea4a4d`/`e0e9e93` on develop + gate verified at HEAD)
- Single render site covering all five result surfaces — **current evidence** (grep) + reviewer verification of the five call sites
- Data still generated/persisted/fed into rewrite; display-only suppression; fail-open only for unknown question context (Task 1 never carries the field) — **current evidence** (`grading-rewrite.service.ts`, `grading-response-validation.ts`, gate expression)
- Guard test pins the gate; old generic regex could not detect removal — **current evidence** (`e0e9e93` diff + focused run 5/5)
- Validation 1360/1360 unit + typecheck 5/5 — **current evidence** at HEAD for web/typecheck; **stateful session evidence** for contracts/api totals (run at `c1445d8`, untouched by the web-only follow-up)
- Review 0 critical / 4 informational with 2 fixed — **stateful session evidence** (reviewer report)
- Admin + cache-less shared view show neither table nor rewrite on Task 2 — **current evidence** for the mechanism (admin strips `fullEssayRewrite`/`submissionId`; shared view depends on rewrite cache), **open product-intent** for acceptance (surfaced in PR, not code)

## Validation

- `pnpm --filter @writebuddy/web test` → 203/203 at HEAD
- `pnpm run typecheck` → 5/5 at HEAD
- Focused guard file re-run → 5/5
- Paths/symbols in new changelog prose exist on disk (`GradingResults.tsx`, `grading-sentence-corrections-section.tsx`, `grading-results-paragraph-feedback.test.tsx`)
- `docs/system-architecture.md` diff-free (verify-only)
- No new evergreen docs files; only this report added under `plans/reports/`

## Docs impact

minor — one changelog release block + one current-version token; no deploy/env/contract surface changed.

## Unresolved questions

- Product intent (carried from PR, not a docs gap): is it acceptable that admin view and cache-less shared view show neither sentence corrections nor rewrite for Task 2? If not, direction is to render the table when `fullEssayRewrite` is unavailable.
- Issue #232 "Code review approved" checkbox unticked despite the passing reviewer report — tick on promote-PR close along with the issue itself.
