# Pre-Landing Review — official ship develop → main (v0.0.50)

Date: 2026-08-18  
Role: code-reviewer (Staff, production-readiness)  
Branch: `develop` @ `4187883` vs `origin/main` `bf0293e`  
Mode: two-pass checklist (`base` + `web-app` + `api`). Read-only. No product edits.

Window already landed via beta PRs #227 (#225 EN leak), #229 (#228 T1 inventory), #230 (#226 T2 templates). This pass = combined production landing risk only. Not “should have been 3 PRs”. Settled beta nits not re-opened.

## Pre-Landing Review: 0 issues (0 critical, 0 informational)

**CRITICAL** (blocking): none.

**Issues** (non-blocking): none.

---

## Scope

- Files: 44 product/docs (`apps/api`, `apps/web`, `docs/project-changelog.md`, `docs/system-architecture.md`, `package.json`). `plans/` ignored unless contradict code.
- LOC: +2263 / −231 (excludes plans)
- Focus: official promote of EN-leak gate + T1 visual inventory + T2 sample templates
- Root version `0.0.50`. Workspace `@writebuddy/api` / `@writebuddy/web` remain `0.0.41` (pre-existing monorepo pattern; tester noted)

Themes:

| Issue | Beta PR | Landing surface |
| --- | --- | --- |
| #225 | #227 | `checkGuideTeacherLanguage` on generate/PATCH only |
| #228 | #229 | luna inventory once; Flash G/C/E text-only; stamp gate |
| #226 | #230 | T2 closed templates + cohesion; essay key `2026-08-18-v1` |

## Scout (before Pass 1)

Changed dependents / data flow:

- Public `GET /writing-questions/:id/{writing-guide,collocations,sample-essay}` unchanged (no new routes, no `force`). Errors still 503 generic. Projection list/detail omit `visualInventory`.
- Admin class guards unchanged. Generate E still `assertEssayDependenciesCurrent` → GET validity. Validity now AND stamp (`surfaceValidity` / `computeSurfaceFlags`). Unstamped T1 G/C = `stale` → essay POST 409.
- `WritingQuestionsModule` adds `Task1VisualInventoryService` (grading client + `OPENAI_MODEL_TASK1`). G/C inject it. Essay does not; it waits G+C then re-read.
- `generateOnDemand` still strips `force` on G+C. After linked force G+C, E cache-hits deps. T1 E then requires `isCurrentTask1VisualInventory` + C stamp.
- Rewrite / evals stamp `IELTS_WRITING_FRAMEWORK_VERSION` only. `selectTask2SampleTemplate` only in sample-essay prompt builder. `TASK_2_GENERATION_RULES` byte-same except sample `adapt*` replace.
- Web chrome VI labels only. `LabeledHint` / IdeaChain = React text nodes. No `dangerouslySetInnerHTML`.
- #228 Important #1 (same-bytes new-URL miss loop) **fixed** in landed code: hash+version match + URL đổi → persist `imageUrl`, no re-vision (`task1-visual-inventory.service.ts:96-102`).
- Lock-6 serving negatives **landed**: guide stamp-less miss (`writing-guide.service.test.ts:699`); colloc stamp-less miss + T2 serve-stale (`collocation.service.test.ts:177-204`). T2 hash **pinned** (`sample-source-identity.test.ts:62-65`).

Verified non-issues (invariants still true — not findings):

- Language check generate/PATCH only. Freshness = `parseGeneratedWritingGuide` (`writing-guide-model-output.ts:97-100`). English current-stamp still HIT (`writing-guide.service.test.ts:554-585`).
- `GUIDE_SCHEMA_VERSION` stays `2026-08-16-v1` (`packages/contracts/src/writing-question-contracts.ts:62`). `COLLOCATION_PROMPT_VERSION` stays `2026-08-15-v1`.
- T1: luna vision once (`createGradingOpenAiClient` + `dataUrl`). G/C/E messages no `image_url`; official DeepSeek flatten still on. Invalid/missing image throw `MISSING_TASK1_VISUAL_MESSAGE`.
- T1 HIT requires `visualContentHash === inventory.imageContentHash` AND `isCurrentTask1VisualInventory` (`task1-visual-inventory.ts:101-123`).
- Public persist inventory `$set visualInventory` only (test cấm `$unset`). G force `$unset writingGuide` only. C force `$unset collocationSuggestions` only. E stale-hash `$unset` only `sampleEssayFrameworks.<currentVersion>`.
- T2 `createSampleSourceHash` omits `visualInventoryDigest`.
- `IELTS_WRITING_FRAMEWORK_VERSION = 2026-08-18-v1`. Lazy GET miss. No fleet prewarm in code. T1 E **không** 503 chỉ vì inventory absent: `generateOnDemand` gọi G+C trước (G tạo inventory), rồi mới check current. 503 chỉ khi image/inventory/C fail.
- Stamp miss trên T1 G cũ (kể cả English) → regen. Combined #227+#229: T1 English không stamp bị đẩy ra không cần bump guide schema. T2 English vẫn serve (cố ý).

## Spec / combined-landing checks

| Risk area | Verdict | Evidence |
| --- | --- | --- |
| Auth on new routes | N/A | 0 endpoint mới |
| EN 503 loop | PASS | check không nằm freshness/parse |
| T1 fail-closed | PASS | inventory throw trước Flash; T1 E rethrow, không legacy fallback |
| Official DeepSeek pixels | PASS | T1 không attach `image_url`; inventory không dùng learning client |
| Public `$unset` siblings | PASS | inventory `$set` only; G/C/E unset đúng 1 field |
| T2 hash blast | PASS | digest omit + pin hex |
| Essay version miss | PASS (cố ý) | key mới; T2 fallback legacy nếu gen fail; T1 không fallback |
| Admin 0-AI GET/PATCH | PASS | learning-content service vẫn `Db` only; PATCH `validateGeneratedWritingGuide`; stamp preserve |
| Admin E deps | PASS | validity AND stamp → T1 chưa inventory không lọt generate E |
| XSS / injection | PASS | inventory/prompt qua `serializeUntrustedWritingData`; vision user text chỉ `task1`; fetch host allowlist + 5MB + redirect re-validate |
| Unbounded paid AI | PASS | vision+Flash bounded 2 attempts; in-flight Map; public không `force`; throttle global 60/60s pre-existing |

Stage 1 (requested ship behavior present): **PASS**.

## Pass 1 — CRITICAL

Checked `checklists/base.md`, `web-app.md`, `api.md`.

| Category | Result |
| --- | --- |
| Injection / HTML | Không SQL interp. Không `innerHTML`. ObjectId validate. Model repair codes không echo raw zod/user vào prompt (`guideRepairFor` default cố định). |
| Race / CAS | Inventory CAS hash+generatedAt hoặc `$exists:false`. URL-only update giữ `generatedAt`. G/C force `$exists:false` sau unset. E CAS hash+generatedAt. Replica in-flight process-local — pre-existing, deploy cấm scale. |
| Fail-open cache | T1 G/C/E không serve warehouse khi stamp/inventory miss. T2 colloc serve-stale + T2 essay legacy fallback = pre-existing, không đổi. |
| Authz / IDOR | Không route mới. Public published-only. `allowUnpublished` chỉ admin generate. |
| Secrets | Không `VITE_*` key. Inventory log tokens/model, không `dataUrl`. |
| Paid AI loop | Stamp miss → 1 fetch bytes; hash match → 0 vision. English generate 2 lần 0 persist, request sau không re-vision nếu inventory đã có. Không loop trong 1 request. |
| Data loss | PATCH không seed cache thiếu. Force `$unset` 1 surface = accepted force contract. Inventory không có public unset (redo vision = mongo `$unset visualInventory`) — lock đã chấp nhận. |
| Public overwrite admin T1 | Mọi T1 G/C hiện tại unstamped → miss. Public lazy gen đè PATCH nếu admin sửa **trước** generate. Pre-existing stale-overwrite; giờ **toàn bộ** T1 stale đến khi stamp. Workflow: generate rồi PATCH. Không bypass. |

Không finding nào sống sau suppression (đã sửa trong diff / invariant đã khóa / không phải failure mode thật).

## Pass 2 — INFORMATIONAL

Reviewed: dead AD clause, `adapt*` non-global replace, admin T1 validity tests thiếu, prewarm C dry-run không parse groups, `system-architecture.md:320` vẫn nói “do not bump `IELTS_WRITING_FRAMEWORK_VERSION`” (inventory-scoped; changelog + code đã bump essay key), changelog `0.0.49→0.0.50` vs main `0.0.48`.

Tất cả: settled beta / docs lệch không đổi runtime / quá yếu để PR-body official promote. Không list lại.

## Edge cases scouted

- Parallel G+C: inventory `inFlight` 1 vision. OK.
- Sequential GET G rồi C: C `findOne` thấy inventory; generate path fetch bytes, hash hit, 0 vision. OK.
- Same-bytes new-URL: persist URL, 0 vision. Tested. OK.
- Same-URL new-bytes (dewatermark): residual lock 10 — isCurrent URL-only; không reopen.
- T1 E sau version bump: G+C tạo inventory trước check. Không 503 chỉ vì field mới absent.
- T1 image host down / không `imageUrl`: 503 G/C/E. Fail-closed cố ý. Smoke ops.
- T2 GET essay miss: gen mới; fail → legacy `sampleEssay` nếu 4-part. Canary phải check key/`generatedAt`, không chỉ HTTP 200.
- Admin PATCH essay: không seed `2026-08-18-v1` từ key cũ. GET fallback `sampleEssay` legacy, không đọc `2026-08-16-v1`.
- Two replicas: 2 vision worst-case. Deploy guide đã cấm.
- Web label VI + `w-24`: test cập nhật. XSS không mở.

## Residual (not findings)

1. Live smoke sau image: 1 T2 sample-essay (mongo `sampleEssayFrameworks['2026-08-18-v1']` + `generatedAt` mới); 1 T1 image reach được từ VPS (inventory + G/C/E, không `image_url` trên Flash); 1 T1 image invalid → 503. Changelog: force chỉ map `6a156b2648e1713b2ca370c6` + 1 chart + 1 process.
2. Cấm `--apply` fleet prewarm / admin regen-all. Lazy miss đúng lock.
3. Redo vision = `$unset visualInventory` (không có nút admin). Force G/C/E không re-vision nếu hash khớp.
4. `docs/deployment-guide.md` vẫn runbook v0.0.48 model pin — không trong window. Làm theo changelog 0.0.50 + pin `LEARNING_CONTENT_MODEL` như cũ.
5. Tester cùng HEAD: `pnpm test` 1388/1388, typecheck 5/5. E2E / `test:ci` ngoài brief.

## Plan / issue completion (do not mutate plan files)

| Item | Code status | Note |
| --- | --- | --- |
| #225 EN leak | complete | generate/PATCH only; freshness không check |
| #228 T1 inventory | complete | stamp gate; fail-closed; no public `$unset` |
| #226 T2 templates | complete | selector + blocks; essay key bump; no guide/rewrite change |

Docs impact of this review: **none**.

## Recommended actions

1. Promote `develop` → `main` từ góc code-risk.
2. Ops canary 3 câu ở residual #1 **sau** auto-deploy. Đừng claim AC live-map trước smoke.
3. Push `4187883` lên `origin/develop` nếu remote còn behind merge-main (tester: local ahead 2).

## Metrics

- Type coverage: không đo. Tester typecheck: 0 errors @ `4187883`.
- Test coverage: không đo. Tester: 1388/1388 (API 1066, web 202, contracts 120).
- Linting: không chạy (`pnpm run check` ngoài brief).

## Unresolved questions

- Prod published T1: bao nhiêu `imageUrl` VPS fetch được (R2 vs youpass)? Quyết định blast 503 — không query prod DB session này. Không phải defect code.
