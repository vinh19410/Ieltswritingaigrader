# Red team — Failure Mode Analyst

Plan: `plans/260818-1204-fix-writing-guide-english-leak/`  
Role: Murphy — race, data loss, cascade, recovery, deploy/rollback.  
Verify: Fact Checker + Contract Verifier (Standard). Không lint/build/test.

## Contract map (grep-verified)

`parseGeneratedWritingGuide` callers (prod):

| Site | file:line | Plan action |
|---|---|---|
| Generate `validate` | `writing-guide.service.ts:333` | đổi → wrapper |
| Admin GET | `admin-question-learning-content.service.ts:82` | giữ parse |
| Admin PATCH incoming | `:143` | đổi → wrapper |
| Admin PATCH stored no-op | `:154` | giữ parse |
| Freshness | `writing-guide-model-output.ts:83` | giữ parse |

`isCachedWritingGuideCurrent` callers (prod):

| Site | file:line | Plan |
|---|---|---|
| `isFreshGuide` | `writing-guide.service.ts:250` | giữ — EN vẫn hit |
| Prewarm apply | `learning-content-prewarm.service.ts:162` | giữ |
| Prewarm inventory | `:209` | giữ — plan chỉ cite `:161-162` |
| Admin badge | `admin-writing-questions.service.ts:602` | giữ |

`validateGeneratedWritingGuide` / `checkGuideTeacherLanguage`: chưa tồn tại. Plan gắn 2 cửa: generate validate + PATCH incoming. Admin PATCH HTTP: `admin-writing-questions.controller.ts:248-261` → `updateWritingGuide` → `:143`.

---

## Finding 1: Force `$unset` rồi gen fail = c2 trống, không rollback, throttle chặn cứu

- **Severity:** Critical
- **Location:** Phase 3 force; `writing-guide.service.ts:294-297` + `:367-377`; controller 503; throttle 2/60s
- **Flaw:** Force xóa cache **trước** AI. Gen fail (repair 1 lần) throw **trước** `updateOne` persist. Không serve-stale. Rollback phase 3: "Force thành công, muốn EN cũ: không có." Retry admin bị `limit: 2 / ttl: 60000`. Plan không snapshot BSON trước `$unset`. Crash process giữa `$unset` và write = lỗ vĩnh viễn đến khi gen thành.
- **Failure scenario:** Harden live, force c2. Flash trả EN ×2 → `ValidatedWritingGenerationError` `not_vietnamese`. Cache trống. Operator retry force lần 2 — vẫn EN — 503. Click lần 3 trong 60s → 429. Public GET miss → cùng loop 2 AI rồi 503 (`writing-questions.controller.ts:66`). `inFlight.finally` xóa key sau reject (`:273-276`) → visitor kế tiếp trả tiền lại. User thấy fallback static, mất "Theo đề bài".
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:294-297`; `:311-364`; `:366-377`; `apps/api/src/ielts-writing-framework/validated-writing-generation.ts:58-100`; `apps/api/src/writing-questions/writing-questions.controller.ts:62-66`; `apps/api/src/admin/admin-writing-questions.controller.ts:61`; `:314-334`; `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx:96-110`
- **Suggested fix:** Snapshot `writingGuide` (export 1 doc) trước force. Đổi thứ tự: gen xong **rồi** `$set` (force = overwrite, không `$unset` trước). Hoặc `$unset` chỉ sau validate OK. Nới throttle force / bypass operator. Serve-stale nếu force fail. Canary unpublished **trước** đụng c2.

## Finding 2: Submit prefetch tự `$unset` essay — phase 3 "không `$unset` essay" sai

- **Severity:** Critical
- **Location:** Phase 3 step 6 + "Không `$unset` essay"; essay hash miss path
- **Flaw:** Plan cấm `$unset` essay tay. Code **tự** `$unset` `sampleEssayFrameworks[version]` khi `sourceHash` lệch. Hash gồm `writingGuideDigest` (`sample-source-identity.ts:39`). Force `$unset` guide → hash miss. Submit page **prefetch** sample essay lúc mount — không cần user bấm mẫu. Hard refresh trong runbook **chính là** trigger cascade.
- **Failure scenario:** Force đang chạy / vừa fail. User (hoặc operator step 6) mở `/submit/6a156b2648e1713b2ca370c2`. `prefetchQuery` gọi GET sample-essay. `currentEntry` miss. Framework `$unset` essay hiện tại (`:173-176`) rồi `getOrGenerateGuide` (`:198`). Guide trống + wrapper fail → essay throw. c2 = Task 1: fallback chỉ khi overview không số (`sample-essay.service.ts:43-45`, `:64-75`). Overview có số → **cả guide lẫn essay** trống. Guide fail vẫn throw — essay không gen thiếu guide (`:190-201`).
- **Evidence:** `apps/web/src/app/components/EssaySubmission.tsx:147-149`; `apps/api/src/ielts-writing-framework/sample-source-identity.ts:27-40`; `apps/api/src/writing-questions/sample-essay-framework.service.ts:169-201`; `apps/api/src/writing-questions/sample-essay.service.ts:36-61`; `apps/web/src/app/server-state-query-options.ts:48-55`
- **Suggested fix:** Phase 3: cấm mở submit page / prefetch đến khi GET guide VI ổn. Essay regen chủ động **sau** guide persist, có snapshot essay. Sửa copy "không `$unset` essay" — ghi rõ auto-unset. Cân nhắc không `$unset` essay khi guide đang generate; giữ entry cũ đến khi essay mới persist (CAS đã có).

## Finding 3: Quote-strip + `<8` SKIP + repair dạy quote = persist EN, force "thành công"

- **Severity:** High
- **Location:** Heuristic bước 2–4; repair text; phase 3 "EN persist = wrapper không live"
- **Flaw:** Researcher-01 đã ghi FN: field **chỉ** quoted EN, remainder ~0 chữ → SKIP. Repair **dạy** model quote EN (`đổi 'sales…' thành 'market share'`). Một field fail cả guide; ngược lại mọi field quoted/skip → `{ok:true}`. Persist EN + stamp `2026-08-16-v1`. Read-path không checker → bake vĩnh viễn. Phase 3 chẩn đoán sai: EN sau force ≠ wrapper thiếu — heuristic bị bypass.
- **Failure scenario:** Repair/initial bọc instruction: `paraphraseHint: "'Paraphrase the chart title and years in one sentence.'"`. Strip quote → rỗng/`<8` → SKIP × mọi field check. Wrapper pass. Force `$set` EN mới. GET 200 EN. Operator thấy `generatedAt` mới, tưởng xong. Leak "đã fix".
- **Evidence:** `plans/reports/researcher-01-vietnamese-guide-language-detector.md:60-75`; `:119-120`; `plans/260818-1204-fix-writing-guide-english-leak/phase-01-start.md:67-74`; `:104-110`; `plans/260818-1204-fix-writing-guide-english-leak/phase-03-force-regen-c2-and-verify.md:109`; `apps/api/src/writing-questions/writing-guide.service.ts:108-115`
- **Suggested fix:** Sau strip, nếu remainder `<8` **và** quoted span là câu EN dài (>N chữ, 0 dấu) → FAIL, không SKIP. Test: field full-quoted EN instruction → `ok:false`. Phase 3: assert dấu Việt trên **mọi** checked field, không chỉ `generatedAt`. Bỏ kết luận "EN = wrapper không live".

## Finding 4: Root cause bilingual vẫn nguyên — harden user line không đủ, force hay 503

- **Severity:** High
- **Location:** Phase 1 "không dịch HARD LIMITS/PER-TYPE"; Task 2 system + repair EN
- **Flaw:** Plan tự nhận leak = few-shot/user EN thắng 1 dòng OUTPUT LANGUAGE. Sửa user line + few-shot values. Giữ: Task 2 `"You are an IELTS Writing teacher…"` (`:60-65`), HARD LIMITS EN, repair `not_vietnamese` **tiếng Anh**, Task 1 PER-TYPE EN (`writing-guide-task1-system-prompt.ts:30-45`). Cùng conflict. 1 repair. Fail → Finding 1.
- **Failure scenario:** Force c2. Initial EN (system EN thắng). Repair EN (repair prompt EN). Throw. `$unset` đã xong. c2 503. Retry cùng prompt → cùng fail.
- **Evidence:** `apps/api/src/writing-questions/writing-guide-prompt-builder.ts:39-41`; `:60-98`; `:114-129`; `apps/api/src/writing-questions/writing-guide-task1-system-prompt.ts:14-49`; `plans/260818-1204-fix-writing-guide-english-leak/phase-01-start.md:117-118`; `plans/reports/researcher-01-vietnamese-guide-language-detector.md:218-219`
- **Suggested fix:** Canary 1 draft **trước** force prod; đo initial/repair ra VI thật. Repair + 1–2 dòng system VI mạnh hơn few-shot. Không force prod đến khi canary persist VI. Cân nhắc 2 repair chỉ lúc force.

## Finding 5: Force lần 2 xóa bản VI vừa ghi

- **Severity:** High
- **Location:** `generateAndPersistGuide` force + inFlight; phase 3 "retry force 1 lần"
- **Flaw:** `force=true` **đợi** in-flight xong (kể cả persist thành công) rồi chạy uncached: `$unset` lại rồi gen. Double-click / retry khi lần 1 chậm / UI timeout = xóa VI mới. Lần 2 fail → trống (Finding 1).
- **Failure scenario:** Force #1 persist VI, chậm, UI 503/timeout. Operator retry. Force #2 `await existing` — #1 đã `$set`. Rồi `$unset`. Repair fail. Cache trống. Bản VI mất, không rollback.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:266-279`; `:294-297`; `apps/api/src/writing-questions/writing-surface-generation-options.ts:17-19`; `apps/api/src/admin/admin-writing-questions.controller.ts:318-325`
- **Suggested fix:** Retry chỉ khi `writingGuide` absent. Cache current + force → confirm / no-op nếu `generatedAt` mới hơn mốc. Idempotent force: không `$unset` nếu vừa self-write. UI disable nút đến khi request xong.

## Finding 6: Admin PATCH wrapper chặn cứu chữa incremental; GET 404 khi cache trống

- **Severity:** High
- **Location:** Lock A PATCH wrapper; GET parse-only; no-op `:154`
- **Flaw:** PATCH incoming qua wrapper **trước** no-op. GET EN 200 → editor đầy EN. Save (kể cả không đổi) → 400 `not_vietnamese`. Sửa 1 field VI, field EN còn lại → vẫn 400. Force fail → GET 404 (`:81-83`) → không PATCH được (cần cache tồn tại `:141`). Cửa cứu duy nhất = force (throttle) hoặc gõ full VI. Plan không có paste-from-dump.
- **Failure scenario:** Force fail, cache trống. Admin mở tab guide = empty. Không save. Throttle chặn generate. Public 503. Muốn sửa tay: phải có cache. Không path tạo PATCH khi absent (comment `:251-253` essay: PATCH never seeds).
- **Evidence:** `apps/api/src/admin/admin-question-learning-content.service.ts:77-83`; `:135-146`; `:141`; `:154-168`; `apps/api/src/admin/admin-writing-questions.controller.ts:248-261`; `apps/web/src/app/components/admin-question-learning-guide-tab.tsx:48-57`; `:64-68`
- **Suggested fix:** Khi cache absent: cho PATCH seed (admin-only) hoặc restore từ snapshot. Cho PATCH mixed nếu ≥1 field đổi sang VI (hoặc warn, không 400 toàn bộ). Giữ 400 chỉ khi **mọi** checked field EN và admin cố bake mới.

## Finding 7: SPA giữ EN 30 phút — `refetchOnWindowFocus: false`, không cache-bust

- **Severity:** High
- **Location:** Phase 3 "Hard refresh / I thấp"; query client
- **Flaw:** Plan coi stale 30m là I thấp, chỉ operator hard refresh. Global `refetchOnWindowFocus: false`. `writingGuideQueryOptions` `staleTime: 30 * 60 * 1000`, `retry: false`. Không persist localStorage — **SPA session** giữ EN. Focus tab / soft nav không refetch. Không `Cache-Control` / ETag / query-key version. User đang làm bài c2 (đúng URL prod) không hard refresh.
- **Failure scenario:** User mở submit c2 trước force, để tab 20 phút. Force xong VI. User vẫn thấy EN. Báo bug "chưa fix". Sample-mode sau đó `invalidateQueries(['writing-guide'])` (`EssaySubmission.tsx:254`) mới kéo VI — user không bấm mẫu thì không.
- **Evidence:** `apps/web/src/app/server-state-query-options.ts:33-45`; `apps/web/src/app/query-client.ts:3-8`; `apps/web/src/app/components/EssaySubmission.tsx:247-254`; `apps/web/src/app/api-client.ts:81-86`; `plans/260818-1204-fix-writing-guide-english-leak/phase-03-force-regen-c2-and-verify.md:108`
- **Suggested fix:** Sau force: bump query key hoặc hạ `staleTime` guide; `refetchOnMount: 'always'` cho guide. Operator: không dựa hard refresh một máy. Đo bằng curl GET, không bằng tab cũ.

## Finding 8: `prewarm-writing-guide --apply` không refuse production

- **Severity:** Medium
- **Location:** Phase 3 "NODE_ENV=production CLI đã refuse"
- **Flaw:** Refuse chỉ `prewarm-learning-content` (`learning-content-prewarm.service.ts:51-56`). `prewarm-writing-guide.command.ts` **không** check `NODE_ENV`. EN stamp current = `cached`, apply không sửa EN (đúng lock A). Sau force fail, c2 **missing** → apply gen c2 **và mọi** stale/missing fleet. Panic ops.
- **Failure scenario:** Force 503. Operator nhớ "prewarm an toàn vì prod refuse". Chạy `prewarm-writing-guide --apply` trên VPS. Sweep published. Mọi miss/stale trả tiền. c2 vẫn EN×2 → fail. Câu stale khác gen (wrapper FP → 503 hàng loạt).
- **Evidence:** `apps/api/src/commands/prewarm-writing-guide.command.ts:42-46`; `apps/api/src/writing-questions/writing-guide.service.ts:169-196`; `:142`; `apps/api/src/writing-questions/learning-content-prewarm.service.ts:51-56`; `plans/260818-1204-fix-writing-guide-english-leak/phase-03-force-regen-c2-and-verify.md:39`
- **Suggested fix:** Sửa plan: 2 CLI khác nhau. Cấm `prewarm-writing-guide --apply` trên prod trong runbook. Thêm refuse `NODE_ENV=production` cho command này nếu muốn parity.

## Finding 9: Không canary / không xác minh wrapper trên process đang chạy trước `$unset` prod

- **Severity:** High
- **Location:** Phase 3 step 1 "Confirm API prod đã chứa wrapper"; rollback deploy
- **Flaw:** Deploy check chỉ `/health` + `/version` (`docs/deployment-guide.md`). Không probe `validateGeneratedWritingGuide`. Rolling/old container rollback (`deployment-guide` giữ container cũ) có thể nhận force. Force trên binary cũ: `$unset` + persist EN (không wrapper) hoặc 503. Phase 3 "wrapper không vào build" phát hiện **sau** khi EN mới bake. Dump dry-run optional, không block — fleet EN khác c2 sống sau "xong plan".
- **Failure scenario:** Merge phase 1, deploy chưa xong / SHA lệch. Force. Binary cũ persist EN, `generatedAt` mới. Leak "worse" — cache EN mới hơn, tưởng đã regen. Hoặc binary mới, canary không chạy, heuristic FN (Finding 3) bake EN. Open question "% fleet EN" bỏ qua → câu EN khác vẫn serve.
- **Evidence:** `docs/deployment-guide.md:24`; `:211`; `plans/260818-1204-fix-writing-guide-english-leak/phase-03-force-regen-c2-and-verify.md:72-79`; `:13-14`; `plans/260818-1204-fix-writing-guide-english-leak/plan.md:122-124`; `apps/api/src/writing-questions/writing-guide.service.ts:108-115`
- **Suggested fix:** Gate force: `GET /version` = SHA phase 1. Canary: POST generate `force=true` trên **draft** unpublished, assert checked fields có dấu. Chỉ rồi force c2. Dump checker trên `dump/writing_questions.bson` **trước** merge — liệt kê id FAIL, không optional im lặng.

---

## Fact-check lệch (không thành finding riêng)

- `writing-guide.service.ts:108-125` = cache-hit **hoặc** return sau gen; 503 nằm controller `:66`, không trong block đó.
- `validated-writing-generation.ts:58` đúng (loop initial+repair).
- `GUIDE_SCHEMA_VERSION` `'2026-08-16-v1'` tại `packages/contracts/src/writing-question-contracts.ts:62` — đúng.
- `collocation.service.ts:298` VI-first — đúng.
- Line chrome phase 2 (Introduction `:65`, IdeaChain `:99-115`, Overview `:34`, fallback `:234`) — đúng.
- Docs impact `none` sai nhẹ: chrome student + 503 miss thường hơn = user-visible.

## Plan tasks

Phase 1–3 vẫn pending. Chưa implement. Không mark complete. Block force prod (P3) đến khi: snapshot, canary draft, sửa quote-SKIP, sửa retry `$unset`.

## Unresolved

- Dump local có c2 EN + essay overview có số không (fallback Task 1 sống/chết)?
- Old manual API container còn listen song song compose không?
- Throttler key = IP hay user? (2 force + 1 nhầm = 429)

```
Status: DONE
Summary: 9 findings. Force `$unset` trước gen + throttle 2/60s + không snapshot = lỗ c2 không rollback. Prefetch sample essay tự `$unset` essay — runbook hard refresh kích hoạt. Heuristic quote-SKIP + prompt bilingual còn EN → persist EN hoặc 503 sau khi đã xóa cache.
Concerns/Blockers: Cấm phase 3 trên prod đến khi có canary draft, snapshot 1-doc, và sửa SKIP quoted-EN. Plan "không `$unset` essay" / "CLI prod refuse" trái code.
```
