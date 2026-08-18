# Docs — official ship v0.0.50 (develop → main)

Date: 2026-08-18  
Scope: evergreen docs sync for guide EN leak + T1 inventory + T2 sample templates  
Branch: `develop` @ `4187883`  
No product code. No commit. Version left at `0.0.50`.

## Evidence checked

- Version: root `package.json` = `0.0.50` (not bumped)
- PRs: #227 (#225), #229 (#228), #230 (#226)
- Language gate: `checkGuideTeacherLanguage` + `validateGeneratedWritingGuide` — generate (`writing-guide.service.ts`) + admin PATCH (`admin-question-learning-content.service.ts`). Freshness = `parseGeneratedWritingGuide` only (`writing-guide-model-output.ts:97-100`)
- `GUIDE_SCHEMA_VERSION` = `2026-08-16-v1` (`writing-question-contracts.ts:62`)
- Student chrome VI: `writing-guide-section-views.tsx`, `writing-guide-task1-section-views.tsx`
- Inventory: `Task1VisualInventoryService` uses `resolveModelForTask('task1')` → `OPENAI_MODEL_TASK1` + image bytes; persist `$set visualInventory` only
- T1 HIT: `hasMatchingTask1VisualStamp` (`visualContentHash === inventory.imageContentHash` + `isCurrentTask1VisualInventory`)
- Fail-closed: `MISSING_TASK1_VISUAL_MESSAGE` (`task1-visual-inventory.ts`); T1 sample GET rethrows (`sample-essay.service.ts:41-43`)
- Official DeepSeek text-only: `buildLearningContentCompletionParams` / `isOfficialDeepSeekHost`
- Public GET projection omits `visualInventory` (`writing-questions.service.ts:49-58,76`)
- T2 hash omits `visualInventoryDigest` (`sample-source-identity.ts:43-45` + pin test)
- Essay key: `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` (`ielts-writing-framework.ts:3`)
- Templates: `TASK2_SAMPLE_TEMPLATE_IDS` / `selectTask2SampleTemplate`; cohesion in prompt only (`formatTask2SampleSystemBlock`)
- Tests/review (session): 1388/1388 + typecheck 5/5; review 0/0
- Last official style: `plans/reports/docs-2026-08-18-official-ship-v0.0.48.md`
- Plan `260815-1443-5` not touched. #225 plan stays in-progress (ops force c2)

## Authority surfaces

| Surface | Action |
| --- | --- |
| `docs/project-changelog.md` | Added official **Released v0.0.50** + validation; added #225 beta bullet; kept #226/#228 beta bullets |
| `docs/system-architecture.md` | Prepended v0.0.50 note; marked v0.0.43 T1 lenient as superseded; T1 sample GET rethrow; constraints essay key vs inventory hash split |
| `docs/project-roadmap.md` | Official version → v0.0.50; shipped block for this window; risk row no longer claims T1 figure-lint fallback |
| `docs/codebase-summary.md` | Prepended v0.0.50 snapshot + WHERE pointers (inventory / template / language check) |
| `docs/deployment-guide.md` | Kept v0.0.48 `LEARNING_CONTENT_MODEL` pin; current essay key `2026-08-18-v1`; no fleet prewarm; T1 fail-closed owner; post-deploy human canary |
| `docs/docker-hub-vps-deploy-runbook.md` | Pointer: pin still required; canary lives in deployment-guide |
| `docs/design-guidelines.md` | Retained (no UI contract change to own) |

## Claims (evidence class)

- Released v0.0.50 covers #225/#228/#226 — **current evidence** (merged PRs + source)
- EN check generate/PATCH only; stale EN current-stamp still serves — **current evidence** (`validateGeneratedWritingGuide` vs `isCachedWritingGuideCurrent`)
- T1 fail-closed invalid/missing image supersedes v0.0.43 lenient downgrade for learning gen — **current evidence** (`Task1VisualInventoryService.fetchVisual`)
- T1 HIT = stamp + current inventory — **current evidence** (`hasMatchingTask1VisualStamp`)
- Official DeepSeek text-only; G/C/E from inventory text — **current evidence** (learning completion flatten + T1 messages drop `image_url`)
- T2 essay key `2026-08-18-v1` lazy miss; no fleet prewarm — **current decision** + **current evidence** (compiled constant; no prewarm in deploy workflow)
- Pin `LEARNING_CONTENT_MODEL` still required — **current decision** (same as v0.0.48)
- Force c2 + map `6a156b2648e1713b2ca370c6` + 1 chart + 1 process + canary — **stateful ops** (human after API live; not release proof)

## Validation

- Paths/symbols in new prose exist on disk
- Env keys: `LEARNING_CONTENT_MODEL` / `OPENAI_MODEL_TASK1` / `LEARNING_CONTENT_API_KEY` match runtime
- Internal links `#learning-content-model` + `#sample-essay-framework-rollout` match headings
- `package.json` still `0.0.50`
- `docs/design-guidelines.md` untouched
- No new evergreen docs files
- `git diff --check` clean on touched docs

## Docs impact

minor — official release line + current T1 fail-closed / essay-key contract. Operator pin procedure unchanged.

## Unresolved questions

- Live force `6a156b2648e1713b2ca370c2` + map/chart/process canary still human after API live (#225 ops)
- Prod published T1: bao nhiêu `imageUrl` VPS fetch được — blast 503 — không query prod DB session này
