# Red-team: Task 1 image-grounded learning content

Lens: Failure Mode Analyst (Murphy). Roles: Fact Checker + Contract Verifier.
Target: plan `260818-1218-task-1-image-grounded-learning-content` (plan.md + 3 phase).
Code: live `develop` as of 2026-08-18. Không sửa plan.

## Code Review Summary

### Scope
- Files: `plan.md`, `phase-01-start.md`, `phase-02-wire-inventory-into-task-1-surfaces.md`, `phase-03-prewarm-inherit-and-live-smoke.md`
- LOC: plan ~115 + P1 ~91 + P2 ~100 + P3 ~122
- Focus: getOrGenerateGuide, colloc cache, generateOnDemand, prewarm inventory()/apply, resolveQuestionVisualContentIdentity, public GET timeout
- Scout findings: freshness gate = inventory *presence* không bind surface; watermark same-URL thật; luna 120s + retry trên first GET; colloc serve-stale; essay fallback T1; CAS overwrite khi hash===live; P3 short-circuit không thấy surface predates inventory

### Overall Assessment
Plan khóa đúng root (DeepSeek flatten `image_url`) rồi chọn freshness contract sai. `Missing inventory = miss` + không bump 3 version + persist inventory độc lập 3 surface = sau deploy, 1 GET guide đầu *cứu* guide rồi *khóa* colloc/essay vào cache độc. Force 3 id không cứu fleet. Prewarm P3 không thấy poison. Validator không bắt class hallucination đang live (warehouse/kiln/visitor centre).

### Critical Issues

#### C1. Inventory presence ≠ surface grounded — fleet T1 giữ colloc/essay độc sau first GET guide

**Contract claim (sai):** T1 hit khi `surfaceFresh && isCurrentTask1VisualInventory`. Missing inventory = miss. Version stamps không bump → surface cũ + inventory mới = "fresh".

P2 architecture:

```text
if !force && surfaceFresh && isCurrentTask1VisualInventory → serve (0 fetch, 0 AI)
```

`isCurrentTask1VisualInventory` (P1 step 1): `task==='task1'` + version + `imageUrl` normalize match + `imageContentHash` non-empty + parse OK. Không digest surface. Không so surface vs inventory.

**Luồng thật sau deploy (mọi T1 published, trừ 3 id force):**

1. Doc: `writingGuide.version === GUIDE_SCHEMA_VERSION` (`2026-08-16-v1`, `writing-question-contracts.ts:62`), `collocationSuggestions.version === COLLOCATION_PROMPT_VERSION` (`2026-08-15-v1`, `collocation.service.ts:29`), không `visualInventory`.
2. User mở đề → `WritingGuidePanel` luôn GET guide (`writing-guide-panel.tsx:21`, mount `EssaySubmission.tsx:334`).
3. `getOrGenerateGuide` (`writing-guide.service.ts:108`): `!force && isFreshGuide`. P2 AND inventory → miss. `getOrGenerate` persist inventory rồi Flash guide mới.
4. User bật sample → GET colloc (`EssaySubmission.tsx:271-274`). Colloc freshness hiện tại (`collocation.service.ts:88-96`) chỉ `version === COLLOCATION_PROMPT_VERSION` + parse. P2 thêm `isCurrentTask1VisualInventory` — lúc này inventory **đã có** → **HIT colloc cũ (warehouse/kiln)**. Không gọi AI. Không nhét nouns.
5. GET sample-essay: `createSampleSourceHash` thêm `visualInventoryDigest` T1 → miss. `generateOnDemand` gọi G+C **không** `force` (`sample-essay-framework.service.ts:191-199`). G hit guide mới. C hit colloc độc. Essay neo warehouse colloc + inventory text. Success criterion "0 warehouse trên 3 surface" vỡ trên colloc + essay.

Đảo thứ tự (click sample sớm): GET colloc miss → persist inventory (`P2` step 3) → Flash fail thì serve-stale (`collocation.service.ts:199-214`) **hoặc** Flash OK. GET guide sau: `isFreshGuide` version+parse (`writing-guide.service.ts:246-251`) AND inventory current → **HIT guide cũ**.

Inventory là singleton persist trước từng surface (`phase-01-start.md:40`, `phase-02`: `inventory = getOrGenerate` rồi Flash). Assumption "inventory chỉ xuất hiện cùng surface regen" **sai**.

Lock 9 force 3 câu không đụng fleet. Lock 6 cấm bump version. Không stamp `imageContentHash` lên guide/colloc.

**Fix bắt buộc:** T1 hit chỉ khi surface mang digest/hash của inventory hiện tại (field trên `writingGuide`/`collocationSuggestions`, hoặc `$unset` 3 surface khi persist inventory mới). Presence-only gate không đủ.

### High Priority

#### H1. First public GET = luna 120s × retry + Flash; fail-closed 503; mixed ungrounded fallback

Lock 8: mọi T1 miss đầu trả 1 vision + Flash trên public GET. Không endpoint async.

Budget thật:
- Fetch bytes: `VISUAL_FETCH_TIMEOUT_MS = 5000` (`question-visual-content-identity.ts:9,33`)
- Luna: `createGradingOpenAiClient` `timeout: 120_000`, `maxRetries: 1` (`grading-openai-runtime.ts:3-9,34-40`) → treo 5xx/hang tới ~240s rồi throw
- `runValidatedWritingGeneration` provider error **không** repair (`validated-writing-generation.ts:58-80`) — 503 ngay
- Flash guide: `new OpenAI(...)` không timeout (`writing-guide.service.ts:84`), `MAX_COMPLETION_TOKENS = 12000` (`:35`)
- Essay GET: inventory + `Promise.allSettled(G,C)` + essay Flash (`sample-essay-framework.service.ts:197-216`)

Public controller nuốt mọi lỗi → 503 (`writing-questions.controller.ts:62-67,79-83,94-98`). Caddyfile không set transport timeout (`docs/deployment-guide.md:339-342`). Plan mitigation "in-flight dedupe; persist inventory trước 3 surface" cắt duplicate token, **không** cắt wall-clock.

Luna 503 cascade:
- Guide: 503
- Colloc: nếu inventory throw ngoài try → 503; nếu trong try (`generateAndPersistSuggestionsUncached` `:184-217`) → serve-stale warehouse
- Essay: `sample-essay.service.ts:43-46` T1 catch → `firstCleanTask1Fallback` essay độc

User thấy guide lỗi + colloc/essay warehouse. Tệ hơn all-fail. Plan risk "H×M" — impact là outage T1 learning trên **mọi** câu chưa force, không phải 3 id smoke.

**Fix:** stamp + prewarm/force fleet T1 (hoặc job nội bộ, không public lazy-pay); budget tường (abort < proxy); colloc đừng serve-stale khi inventory miss/fail; essay T1 đừng fallback ungrounded khi inventory/guide fail.

#### H2. Same-URL-new-bytes là path production, không phải cạnh watermark lý thuyết

Lock 10 + P2: GET **không** fetch bytes. `isCurrent` chỉ URL + hash non-empty. Re-fetch chỉ generate/force/prewarm.

Watermark **giữ nguyên** `imageUrl` khi đã là R2 key:

```112:134:apps/api/src/admin/admin-writing-questions.remove-watermark.test.ts
  it('reuses the existing R2 key when imageUrl is already an R2 URL, keeps imageUrl identical, ...
    assert.equal(result.imageUrl, doc.imageUrl);
```

Pixels đổi, URL không. GET hit inventory cũ. 3 surface (sau C1 còn lệch) không regen. Plan: "Không hook watermark pipeline", risk M×M. Sai threat model — dewatermark là admin action có sẵn.

`resolveQuestionVisualContentIdentity` (`question-visual-content-identity.ts:22-76`) hash bytes thật. Plan cố ý không gọi nó trên GET. Hash gate chết đúng lúc bytes đổi.

**Fix:** watermark / R2 overwrite phải `$unset visualInventory` (và stamp surface) hoặc GET generate path so live hash khi `sourceImageUrl`/watermark flag đổi. Không để URL equality thay bytes.

#### H3. CAS inventory cho overwrite khi `hash===live`; không invalidate surface

P1 CAS: `imageUrl` khớp + (`visualInventory` absent **hoặc** `imageContentHash` === live **hoặc** === hash lúc start). `matchedCount !== 1` → `'Question source changed during generation'`.

Hệ quả:
- 2 replica/2 process (in-flight `Map` per-process, `writing-guide.service.ts:73`; inventory copy cùng pattern P1 `:36`) cùng luna → write 2 lần, last wins. JSON features khác, `imageContentHash` giống.
- `isCurrent` vẫn true. Guide/colloc hit (C1). Essay hash `digestCachedSurface(visualInventory)` đổi (`sample-source-identity.ts:27-29`) → miss → essay mới neo guide/colloc cũ.
- Force C (`admin-writing-questions.controller.ts:338-362`) `force=true` → P1 reuse vision nếu hash+version current, persist inventory không `$unset` guide (P1 step 6 cấm). Guide độc + inventory "current".

P1 rollback: "Không `$unset` 3 surface". Đúng file ownership, sai invariant.

**Fix:** persist inventory mới ⇒ `$unset` guide/colloc/essay **hoặc** stamp digest lên từng surface rồi miss khi lệch. CAS: reject overwrite khi inventory present + hash===live (reuse, đừng write lại).

#### H4. Prewarm P3 short-circuit không thấy surface predates inventory

Apply guide hôm nay (`learning-content-prewarm.service.ts:156-165`):

```160:165:apps/api/src/writing-questions/learning-content-prewarm.service.ts
      if (
        doc.writingGuide?.version === GUIDE_SCHEMA_VERSION
        && isCachedWritingGuideCurrent(doc.task, doc.writingGuide.sections)
      ) {
        return { status: 'success', detail: 'cached' };
      }
```

P3 thêm `isCurrentTask1VisualInventory` — sau C1 inventory đã có → vẫn `cached`. Dry-run colloc (`:216-220`) + P3 "T1 thêm inventory current": version + inventory → `cached`. `prewarmQuestion` colloc (`collocation.service.ts:124-127`) cùng cửa.

`assertLocalOnlyRun` (`:53-58`) — prewarm **không chạy prod**. Lock 9 cấm fleet apply. P3 không phải mitigation production.

Essay `isEntryCurrent` miss vì hash P2 — `generateOnDemand` lại hit C độc (H1/C1).

**Fix:** prewarm predicate = cùng stamp surface↔inventory như serving. Prod cần path apply (admin batch hoặc nới local-only) nếu không force hết T1.

### Medium Priority

#### M1. Validator không bắt class hallucination đang live

P1 fail: `features` rỗng / mọi label ∈ {building, area, place, ...} / `notes` dính figure (`ielts-writing-overview-figure-lint.ts:19-22`). Không có warehouse, kiln, visitor centre, car park, river, trench.

Luna "transcribe" warehouse → parse OK → 0 repair (`validated-writing-generation.ts:58` repair chỉ khi validate fail) → 3 surface inherit. Option E ("prompt-only don't invent") đã reject cho Flash (`plan.md` Rejected). Inventory dùng đúng approach đó + denylist generic vô dụng với bug production.

Smoke 3 câu (`phase-03`: map `6a156b2648e1713b2ca370c6` + 1 chart + 1 process, operator chọn lúc deploy). Chart/process id open question. Fleet không đọc.

**Fix:** gold-noun check không làm được không có pixels — ít nhất stamp + force/prewarm hết T1 map; denylist thêm noun đã bịa trên live; fail nếu `visualType=map` mà features không giao với label set tối thiểu khi smoke id biết trước.

#### M2. Admin validity / essay deps không biết inventory — force essay neo cache độc

`getWritingGuide` validity = `version === GUIDE_SCHEMA_VERSION` (`admin-question-learning-content.service.ts:92`). Colloc tương tự (`:107`). P2 chỉ thêm field type (`:46-57`), "validity tự theo hash" — **sai** cho G/C (không hash).

`assertEssayDependenciesCurrent` (`admin-writing-questions.controller.ts:401-409`) cho POST generate-sample-essay khi G+C "current" theo version. `generateOnDemand` strip `force` khỏi deps (`sample-essay-framework.service.ts:191-196`). Admin force essay sau C1 → essay mới từ guide/colloc độc.

Operator smoke P3 force G→C→E 3 id thì ổn. Nút generate từng surface / regenerate essay only thì không.

#### M3. Fact-check lệch + ownership chồng

| Claim | Thực tế |
|---|---|
| Lock 13 "GET không fetch" (`plan.md` Risks) | Locked decisions chỉ #1–#10. Ghost lock. |
| `prewarm-learning-content.command.ts:101-106` (P3) | File thật `apps/api/src/commands/prewarm-learning-content.command.ts:100-109`. Không nằm writing-questions. `--task` flag đúng; inherit không ở dòng đó. |
| "File ownership không chồng" (`plan.md` Phases) | P2 owns `collocation.service.ts` (freshness + `prewarmQuestion:124-127`). P3 "Modify colloc prewarmQuestion nếu P2 chưa gắn". Cùng file. |
| Docs `:320` learning note | Khớp `docs/system-architecture.md:320`. |
| Flatten `learning-content-completion-params.ts:33-35` | Khớp. |
| Lenient `writing-guide.service.ts:306-309,386-394` | Khớp. |
| Essay throw `:215-216` | Khớp. |
| Projection omit inventory `:49-58,:76` | Khớp; `mapDocToResponse:83-93` không có field. |
| `toResponse` admin `:567-585` | Khớp omit. |

### Low Priority

Không. Style không phải failure mode.

### Edge Cases Found by Scout

- Race GET guide ∥ GET colloc ∥ GET essay (sample click): 3 in-flight map riêng; inventory map dedupe 1 process; 2 write surface lệch.
- CAS miss giữa persist inventory và persist guide: inventory có, guide không → retry Flash OK; nếu guide cũ còn → C1 hit.
- Same URL, bytes mới giữa 2 luna: second CAS fail (`hash !== live && !== start`) → public 503; next GET `isCurrent` với hash A, live B → stale vĩnh viễn (H2).
- T1 không `imageUrl`: fail-closed throw; essay fallback warehouse (`sample-essay.service.ts:43-46`).
- `force=true` inventory reuse nếu hash+version current (P1) — `$unset visualInventory` mới re-vision. Smoke fail lần 1 nếu luna bịa rồi force lại không unset → giữ inventory độc.
- T2 hash: snippet P2 conditional key đúng **nếu** không `JSON.stringify` object có `visualInventoryDigest: undefined`. Test equality bắt buộc; plan có.
- `AiUsageType` thêm `task1_visual_inventory` (`ai-usage-log.types.ts:3-10`) — grep switch exhaust chưa có default an toàn mọi call site; risk L.

### Positive Observations

Không. Threat model freshness sai thì phần còn lại (drop `image_url`, official flatten no-op, T2 hash conditional) không cứu production.

### Recommended Actions

1. **Block cook P2 freshness as specified.** Đổi contract: T1 cache hit = surface stamp === `visualInventory.imageContentHash` (hoặc digest JSON). Presence-only cấm.
2. Persist inventory mới ⇒ invalidate 3 surface (hoặc stamp). CAS không overwrite inventory current cùng hash.
3. Colloc: bỏ serve-stale khi T1 inventory miss/fail/hash lệch. Essay T1: bỏ fallback ungrounded khi generate fail vì visual/inventory.
4. Đừng dựa public first GET + force 3 id. Prod path regen T1 (admin batch hoặc nới prewarm). Watermark `$unset visualInventory` + stamp.
5. P3 predicate phải === serving stamp, không AND presence. Ownership colloc: một phase.
6. Validator/smoke: denylist live nouns; chart/process id chốt trước cook, không "operator lúc deploy".

### Metrics
- Type Coverage: n/a (plan review)
- Test Coverage: n/a — test plan không cover C1 (colloc hit sau inventory-from-guide), H2 watermark, H3 CAS overwrite, essay fallback
- Linting Issues: n/a
- Line citations verified: 18/20 plan refs khớp; 2 lệch (lock 13, command path)

### Unresolved Questions
- Có bao nhiêu T1 published trên prod? Plan không đếm → blast radius first-GET/C1 chưa lượng hóa.
- Caddy/VPS `reverse_proxy` transport timeout thực tế besides file mẫu? Không thấy override trong repo.
- 1204 english-leak cook khi nào trên `writing-guide.service.ts`? Overlap vẫn mở.

---

Status: DONE
Summary: Freshness presence-only + persist inventory độc lập 3 surface phá mục tiêu grounded trên fleet; first GET luna/503 + watermark same-URL + CAS overwrite làm độc bền.
Concerns/Blockers: C1 block implement P2 như viết. Không cook khi freshness còn AND inventory present.
