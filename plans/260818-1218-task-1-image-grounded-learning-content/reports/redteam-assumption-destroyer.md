# Red-team: Assumption Destroyer — Task 1 image-grounded learning content

**Date:** 2026-08-18  
**Lens:** Assumption Destroyer + Fact Checker + Contract Verifier  
**Scope:** plan.md + phase-01/02/03 vs live code. Read-only. Không sửa plan.

Verdict: plan khóa đúng root (DeepSeek flatten) rồi dựng success criteria lên **6 giả định chưa chứng minh**. 4 cái đã gãy trong repo. 2 cái gãy nếu implementer copy idiom hiện có. Smoke 3 id sau deploy không cứu fleet.

---

## Findings

### 1. Luna transcribe map — giả định then chốt, đã fail trên đúng câu này

**Assumption:** `OPENAI_MODEL_TASK1` + dataUrl + prompt “transcribe mọi label” cho ra house/temple/stadium/toilet/palace/sea; không warehouse/kiln.

**Condition plan trượt success:** luna emit 1 noun Cambridge-prior (`warehouse`/`kiln`/`visitor centre`). Parse **pass**. 1 repair **không chạy**. 3 Flash inherit. GET hit mãi vì hash-gate.

**Evidence:**

- Live guide luna-era **đã** bịa “nhà kho và lò nung” (`reports/researcher-01-task1-image-ungrounded-root-cause.md:17`). Researcher không chứng minh guide 08-16 có/không pixels; RC4 đứng dù có pixels (prompt/validator không ground feature).
- Grading score **không** gửi `image_url` (`reports/researcher-02-task1-image-grounding-options.md:75`). Rewrite dataUrl dùng `OPENAI_MODEL`, không `OPENAI_MODEL_TASK1` (`grading-rewrite-generation.ts:86-90` + `grading-openai-runtime.ts:26-32`). Plan ghép TASK1 + vision — **contract mới**, không có bake-off (`researcher-02:327-328`).
- P1 fail codes: `empty_features` / `generic_features` / `invented_figures` / `invalid_json` (`phase-01-start.md:19`). Không có `invented_noun`. `runValidatedWritingGeneration` repair chỉ khi `validate` fail (`validated-writing-generation.ts:58-72`).
- Success criterion live map (`plan.md:72`) chỉ operator GET sau deploy (`phase-03-prewarm-inherit-and-live-smoke.md:81-97`). CI 0 gold nouns. Option D (noun validator) bị reject vì “không có gold” — rồi plan dùng luna làm gold.

**Contract:** persist inventory trước 3 surface (`plan.md:96`) = poison locked trước Flash.

---

### 2. Generic-label denylist không đụng bug production

**Assumption:** denylist exact `building|area|place|feature|location|structure|item|thing|object|region|facility|zone` chặn inventory rác.

**Condition plan trượt success:** luna trả `warehouse`, `kiln`, `visitor centre`, `car park`, `river`, `trench` (đúng live essay — `researcher-01:32`). Không exact-match denylist. “Mọi label generic” (`phase-01-start.md:19`) → mix 1 label thật + 5 noun bịa = **pass**.

**Evidence:**

- Denylist P1: 12 từ generic. Live invented nouns: 0 overlap.
- `overviewContainsSpecificFigures` (`ielts-writing-overview-figure-lint.ts:19-22`) chỉ `%` / currency / million / “N stages”. `"2 ancient houses"` không fail. `"warehouse"` không fail.
- Prompt “cấm bịa warehouse/kiln” (`phase-01-start.md:45`) = Option E đã reject cho Flash (`plan.md:84`). Cùng approach, model khác.

**Fact:** fail-closed ở đây là schema, không phải grounding.

---

### 3. Hash-only freshness không encode pixels — watermark / R2 reuse làm GET serve inventory cũ

**Assumption:** GET so `visualInventory.imageUrl` vs `question.imageUrl` + version + hash non-empty là đủ “image-grounded”. Không re-fetch bytes (`plan.md` lock 6, 10).

**Condition plan trượt success:** cùng URL, bytes mới. Inventory + 3 surface vẫn `current`. Student đọc nouns của ảnh cũ.

**Evidence:**

- P1 `isCurrentTask1VisualInventory`: `imageUrl` normalize === `question.imageUrl` + `imageContentHash` **non-empty** + version + parse (`phase-01-start.md:64`). Không so live SHA-256.
- `resolveQuestionVisualContentIdentity` chỉ chạy generate/force (`phase-01-start.md:32-36`). Public hit 0 fetch (`phase-02:22`).
- Watermark admin **cố ý** không đổi `imageUrl` khi reuse R2 key (`admin-writing-questions.service.ts:355-358`). Scout đã flag (`reports/scout-task1-image-grounded-learning-content.md:160-161`). Plan: “Không hook watermark pipeline” (`plan.md:94`).
- Force G/C/E **reuse** inventory nếu hash+version match (`phase-01-start.md:24`). Watermark xong, force **không** re-vision.

**Contract conflict:** success “hit không fetch bytes” (`plan.md:70`) vs “neo vào pixels”. Cùng URL ≠ cùng pixels — đây là contract watermark, không phải edge hiếm.

---

### 4. T2 hash “chỉ thêm key khi task1” — test plan là phantom cho regen fleet

**Assumption:** `if (task==='task1') payload.visualInventoryDigest = …` → T2 byte-identical (`phase-02:76-79`).

**Condition plan trượt success:** implementer viết `visualInventoryDigest: digestCachedSurface(input.visualInventory)` luôn. T2 không field → digest `'absent'` (`sample-source-identity.ts:27-29`). JSON thêm key. **Mọi** T2 essay `sourceHash` miss → lazy regen T2. Lock 5/7 chết.

**Evidence:**

- Hash hiện tại **không** có key đó (`sample-source-identity.ts:34-41`).
- Callers truyền **cả doc**: `sample-essay-framework.service.ts:170,229,356`, `sample-essay.service.ts:80`, `admin-question-learning-content.service.ts:259,409,435`.
- Test plan (`phase-02:79`): `createSampleSourceHash(t2Base) === createSampleSourceHash({...t2Base, visualInventory})`. Cả hai phía dùng **hàm mới**. Nếu hàm mới luôn gắn `'absent'`, test **xanh**, hash production T2 **đổi**. Không fixture hash cũ.
- File test thật: `apps/api/src/ielts-writing-framework/sample-source-identity.test.ts` — P2 liệt kê như nằm cạnh writing-questions (`phase-02:59`). Sai path.

**Fact:** snippet P2 đúng. Test P2 không khóa snippet. 1 dòng sai = T2 fleet regen.

---

### 5. Fail-closed + missing inventory = miss → 503 gần như mọi T1 public GET đầu sau deploy

**Assumption:** fail-closed chỉ đụng ảnh invalid/missing; T1 có ảnh vẫn 200. “Không 503 all T1”.

**Condition plan trượt success / availability:** sau deploy **mọi** T1 không có `visualInventory` → freshness miss (`phase-02:21`) → generate → bất kỳ `undefined` từ identity **hoặc** luna fail → throw `'Missing or invalid Task 1 visual'` → public 503.

**Evidence:**

- Public controller nuốt mọi Error → `503 Writing guide/Collocation/Sample essay generation failed` (`writing-questions.controller.ts:62-66,78-82,94-98`).
- Identity: timeout 5s, non-`image/*`, >5MB, redirect fail, **mọi catch → `undefined`** (`question-visual-content-identity.ts:32-33,54-82`). Không retry.
- Luna client timeout 120s (`grading-openai-runtime.ts:3,34-39`). Reverse-proxy thường 60s → 504, persist không chắc.
- Prewarm prod **cấm** (`learning-content-prewarm.service.ts:53-58`). Lock 9: force **chỉ 3 id**. Lock 8: public lazy-pay vision.
- Hiện tại T1 guide **lenient** — invalid/missing image vẫn gen (`writing-guide.service.ts:306-309,386-394`). Sau plan: throw. Cùng GET đang 200 cache (`GUIDE_SCHEMA_VERSION` + parse, `:246-251`) trở thành miss+503.
- Live map host `cms.writebuddy.io.vn` (researcher-01:28). Default allowlist `cms.youpass.vn` (`grading-rewrite-source.ts:40-44`). Prod sống nhờ `R2_PUBLIC_URL` / `SAMPLE_ESSAY_IMAGE_HOSTS`. Env thiếu trên 1 replica → identity `undefined` → 503 all T1.

**Contract:** “T1 ảnh invalid → throw” (`plan.md:71`) đúng với 1 câu. Kết hợp “missing inventory = miss” + no prod prewarm = **fleet invalidate ngầm** mọi T1 published. Fail-closed không còn là policy ảnh; là outage path cho first-hit.

---

### 6. Admin force không re-vision 3 lần — trái idiom force hiện có; force cũng không chữa inventory độc

**Assumption:** `force=true` re-fetch; hash+version match → reuse 0 luna (`phase-01-start.md:24,66`). Smoke 3 POST = 1× `task1_visual_inventory` (`phase-03:96`).

**Condition plan trượt (cost / smoke):**

1. Implementer copy force guide: `$unset` rồi gen (`writing-guide.service.ts:294-298`). Colloc/essay force cùng pattern. 3 POST = 3 luna.
2. Luna bịa warehouse lần 1. Force G→C→E **reuse** inventory độc (hash match). 3 Flash inherit. Smoke GET vẫn warehouse. P3 nói phải `$unset visualInventory` rồi force (`phase-03:20`) — script smoke **không** unset (`phase-03:85-91`).

**Evidence:**

- Essay `force` **strip** khỏi deps (`sample-essay-framework.service.ts:191-199`). Essay force không đụng inventory trừ khi G miss.
- `assertEssayDependenciesCurrent` chỉ `validity === 'current'` version/hash admin (`admin-writing-questions.controller.ts:401-408`). Admin thấy guide current dù không inventory. Side-effect: essay generate kéo G miss → vision giữa lúc operator nghĩ deps đã xong.
- In-flight `Map` process-local (`writing-guide.service.ts:73`). Multi-instance: N luna / câu.

**Contract:** “force không re-vision 3 lần” chỉ đúng nếu inventory force **khác** mọi force khác trong repo. Plan không ghi test “3× force = 0 luna khi inventory current”. P1 tests: empty/generic/same-URL-new-bytes/allowlist/hash-match (`phase-01-start.md:28`) — không có admin G→C→E.

---

### 7. Essay public fallback phá success “0 warehouse” trên đúng surface user đọc

**Assumption:** fail-closed / inventory miss → không serve nội dung độc.

**Condition plan trượt success:** `GET .../sample-essay` sau deploy. Hash T1 đổi (thêm digest) → miss → `generateOnDemand` throw (bytes/luna/Flash) → `firstCleanTask1Fallback` trả essay cũ warehouse nếu overview không có số (`sample-essay.service.ts:42-46,64-75`). HTTP 200.

**Evidence:**

- Live essay overview qualitative (warehouse/kiln, không figure) → lint overview **pass** → fallback hợp lệ.
- P2 biết, ghi “ngoài scope” (`phase-02:97`). Success criterion vẫn đòi 0 warehouse trên live map (`plan.md:72`) — không loại trừ essay GET.
- Guide/colloc 503; essay 200 độc. Split-brain.

**Fact-check citation:** `:43-46` đúng.

---

### 8. Citation / path sai — cook sẽ mở nhầm file

| Plan cite | Thực tế |
|---|---|
| `prewarm-learning-content.command.ts:101-106` (P3 Related = writing-questions/) | File: `apps/api/src/commands/prewarm-learning-content.command.ts:100-108`. `--task` đúng. Path sai. |
| `sample-source-identity.test.ts` cạnh writing-questions (P2:59) | `apps/api/src/ielts-writing-framework/sample-source-identity.test.ts` |
| `question-visual-content-identity.ts:22-76` | Function `22-85` (catch/finally). Loop chính ~22-76. |
| `learning-content-completion-params.ts:33-35` flatten URL | **Đúng** |
| `writing-guide.service.ts:306-309,386-394` lenient | **Đúng** |
| `writing-guide.service.test.ts:509-604` block lenient; `:553-575` official flatten | **Đúng** |
| `sample-essay-framework.service.ts:215-216` hard-require | **Đúng** |
| `collocation.service.ts:31-47` không `imageUrl` | **Đúng** |
| `writing-questions.service.ts:49-58,76,83-93` projection omit | **Đúng** — `$set visualInventory` không leak public nếu không thêm field |
| `docs/system-architecture.md:320` | **Đúng** (learning-content note) |
| `writing-questions.module.ts:14-21` providers | **Đúng** |

P2/P3 cùng đụng `collocation.service.ts` (`phase-02:56` vs `phase-03:52`). Sequential thì sống; song song = conflict. 1204 stub cùng `writing-guide.service.ts` — plan ghi, không `blockedBy`.

---

## Giả định then chốt — điều kiện chết

| # | Assumption | Chết khi | Success criteria gãy |
|---|---|---|---|
| A | Luna caption đúng map | Luna emit warehouse/kiln (đã xảy ra 08-16 trên cùng Q) | `plan.md:72` 0 invented nouns |
| B | Denylist chặn rác | Noun bịa **cụ thể** (đúng bug live) | Goal 1–2 (`plan.md:53-54`) |
| C | Hash+URL = pixel identity | Watermark/R2 reuse cùng URL (`admin-writing-questions.service.ts:355-358`) | “image-grounded” sau admin image op |
| D | Digest chỉ T1 | `digestCachedSurface` luôn vào payload | T2 hash đổi (`plan.md:73`) |
| E | Fail-closed ≠ 503 fleet | Missing inventory + identity `undefined` / luna down; không prewarm prod | T1 public 503; criterion 70–71 vs availability |
| F | Force 3 surface = 1 vision, chữa độc | Copy `$unset` idiom; hoặc force reuse inventory độc | Smoke 3 POST không hết warehouse; $$ luna ×3 |

---

## Fact-check tóm tắt

Đúng: flatten official (`learning-content-completion-params.ts:33-35,55-56`); colloc text-only (`collocation.service.ts:291-304`); 3 version stamps (`writing-question-contracts.ts:62`, `collocation.service.ts:29`, `ielts-writing-framework.ts:3`); essay hard image (`sample-essay-framework.service.ts:215-216`); prewarm local-only (`:53-58`); apply short-circuit bỏ inventory (`:160-164`); public/admin DTO hiện omit field lạ.

Sai / thiếu: path CLI prewarm; path test hash; TASK1 vision chưa proven; denylist ≠ live nouns; T2 test không khóa hash production; smoke không `$unset` khi inventory độc; essay fallback ngoài scope nhưng trong success criterion.

---

## Unresolved

- Prod `SAMPLE_ESSAY_IMAGE_HOSTS` đủ `cms.writebuddy.io.vn` trên mọi replica? (`.env.prod` có `R2_PUBLIC_URL`; không đọc secret runtime.)
- Gateway timeout public GET vs luna 120s?
- Số T1 published không `imageUrl` / host chết — fail-closed vĩnh viễn?
- 1204 có cook `writing-guide.service.ts` trước P2 không?

---

Status: DONE  
Summary: 6 giả định then chốt; 4 gãy trong code (luna đã bịa, denylist miss live nouns, hash≠pixels, fail-closed+miss=503 fleet). T2 hash và force-reuse gãy nếu copy idiom hiện có. Success “0 warehouse” không được CI khóa và bị essay fallback phá.  
Concerns/Blockers: không cook P2 khi A/B/E chưa chốt — inventory độc nhân 3 surface.
