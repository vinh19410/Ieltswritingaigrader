# Docs — official ship v0.0.48 (develop → main)

Date: 2026-08-18  
Scope: evergreen docs sync for admin QC + learning-content model isolation  
Branch: `develop` @ `c86053f`  
No product code. No commit. Version left at `0.0.48`.

## Evidence checked

- Version: root `package.json` = `0.0.48` (not bumped)
- PRs: #215 (#214), #217 (#216 closed), #219 (#196), #221 (#220), #223 (#222)
- `submissionCount`: `packages/contracts/src/admin-writing-questions-contracts.ts`
- Edit page: `apps/web/src/routes/admin/questions.$questionId.tsx`
- Zero-AI GET/PATCH: `AdminQuestionLearningContentService` + controller comments
- Generate: `POST /admin/questions/:id/generate-*` + `@Throttle` 2/60s
- Linked G→C→E: `run-admin-question-regenerate-all-learning-content.ts`
- Model isolation: `resolveLearningContentRuntime` default `deepseek-v4-flash`; no fallback to `OPENAI_MODEL`
- Env keys only: `LEARNING_CONTENT_MODEL` / `LEARNING_CONTENT_BASE_URL` / `LEARNING_CONTENT_API_KEY` (in `apps/api/.env.example` + runtime)
- Tests/review (context): 1330/1330 + typecheck 5/5; 0 critical / 0 informational
- Last official style: `git show 3b13ffe -- docs/`
- Plan `260815-1443-5` not touched

## Authority surfaces

| Surface | Action |
| --- | --- |
| `docs/project-changelog.md` | Added 2026-08-18 official release line; kept 2026-08-17 #222/#196; added #214/#216/#220 |
| `docs/system-architecture.md` | Last updated 2026-08-18; prepended v0.0.48 note; kept v0.0.47 parse-on-read |
| `docs/deployment-guide.md` | Last updated 2026-08-18; LEARNING_CONTENT pin-before-image marked required for this official image |
| `docs/docker-hub-vps-deploy-runbook.md` | Pointer: pin luna before this image; procedure stays in deployment-guide |
| `docs/project-roadmap.md` | Official version → v0.0.48; shipped admin QC + model isolation; removed unshipped review/publish item |
| `docs/codebase-summary.md` | v0.0.48 snapshot; admin list/edit WHERE rows no longer claim Dialog-only edit |
| `docs/design-guidelines.md` | Retained (no admin UI contract) |

## Claims (evidence class)

- Released v0.0.48 covers #214/#216/#196/#220/#222 — **current evidence** (merged PRs + source)
- `submissionCount` list-only — **current evidence** (contracts + service)
- GET/PATCH learning surfaces zero-AI — **current evidence** (controller comments + learning-content service)
- Linked regenerate is web orchestration over existing generate POSTs — **current evidence** (hook + no mega-endpoint)
- Learning surfaces use `LEARNING_CONTENT_MODEL` default Flash; rollback is SET luna — **current evidence** (runtime helper)
- Pin-before-image required for this official image — **current decision** + **current evidence** (deploy guide + default Flash)

## Validation

- Paths/symbols in new prose exist on disk
- Env keys match `learning-content-openai-runtime.ts` + `apps/api/.env.example`
- Internal link `./deployment-guide.md#learning-content-model` matches heading `## Learning content model`
- `package.json` still `0.0.48`
- `docs/design-guidelines.md` untouched
- No new evergreen docs files

## Docs impact

minor — official release line + stale shipped/unshipped status. Operator pin procedure already existed.

## Unresolved questions

None
