# Red-team: Security Adversary — rewrite after grade uses DeepSeek

Date: 2026-08-23
Lens: key exfil, constructor DoS, quota burn, dataUrl leak, env mixup
Roles: Fact Checker + Contract Verifier
Plans: `plan.md`, `phase-01-start.md`, `phase-02-tests-for-rewrite-model-routing.md`, `phase-03-docs-env-and-operator-smoke.md`

Verdict: **HOLD**. Lock #6 (“không gửi `OPENAI_API_KEY` sang DeepSeek”) là claim, không phải control. Plan reuse `isOfficialDeepSeekHost` + `resolveLearningContentRuntime` y nguyên: trailing-dot FQDN và HTTP vẫn là official-miss; dedicated key chỉ có mặt, không khác `OPENAI_API_KEY`. Constructor throw là process-wide DoS; `.env.example` đã ghim official host + key rỗng. `dataUrl` 5MB và quota free-tier không được chặn.

---

## Finding 1: Hostname check lệch FQDN — `OPENAI_API_KEY` đi `api.deepseek.com`

- **Severity:** Critical
- **Location:** Phase 1, Locked decisions #6 + Requirements “reuse `resolveLearningContentRuntime`”; Phase 2 official key-gate
- **Flaw:** Lock #6 và Security Considerations cấm gửi `OPENAI_API_KEY` sang DeepSeek. Control thật là `hostname.toLowerCase() === 'api.deepseek.com'`. Node `URL` giữ trailing dot: `https://api.deepseek.com.` và `https://api.deepseek.com%2e` → hostname `api.deepseek.com.` → official = false → `apiKey = dedicatedKey || OPENAI_API_KEY`. DNS FQDN vẫn resolve cùng A record. Unit test chỉ cover exact host / empty / `gateway.example.com` — không trailing-dot. Plan mở rewrite (mọi grade, auto-fetch) qua helper này mà không siết host check.
- **Failure scenario:** Operator (hoặc copy-paste docs) set `LEARNING_CONTENT_BASE_URL=https://api.deepseek.com.` hoặc `%2e`, không set `LEARNING_CONTENT_API_KEY`. API boot được. Mọi text rewrite đưa `Authorization: Bearer $OPENAI_API_KEY` lên `api.deepseek.com`. Key grading/vision bị third-party thu. Lock #6 fail đúng path plan reuse.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md:47`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-01-start.md:25,29,90`; `apps/api/src/writing-questions/learning-content-openai-runtime.ts:14-21,38-45`; `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts:17-30,91-98`; `apps/api/src/grading/grading-rewrite.service.ts:42-47`
- **Suggested fix:** Normalize hostname (`replace(/\.$/, '')`), bắt `protocol === 'https:'`. Throw nếu host là DeepSeek (kể FQDN/IP documented) mà `LEARNING_CONTENT_API_KEY` thiếu **hoặc** `=== OPENAI_API_KEY`. Phase 2 thêm case `https://api.deepseek.com.` + chỉ `OPENAI_API_KEY` → throw.

---

## Finding 2: Constructor throw là DoS cả process; default env official + key rỗng

- **Severity:** High
- **Location:** Phase 1 Risk + Success Criteria; Phase 3 “không đổi giá trị default env”
- **Flaw:** `GradingRewriteService` constructor gọi `resolveLearningContentRuntime` ở Nest boot, không lazy. Official host + `LEARNING_CONTENT_API_KEY` trim-empty → throw → cả `GradingModule` (grade, paywall, rewrite) không lên. `.env.example` đã `LEARNING_CONTENT_BASE_URL=https://api.deepseek.com` và `LEARNING_CONTENT_API_KEY=`. Phase 3 cấm đổi default. Success P1 nói boot được khi chỉ có `OPENAI_API_KEY` **nếu** host không official — mâu thuẫn với file env cook được lệnh giữ nguyên. Response “Deploy pin key trước image” không phải control.
- **Failure scenario:** Clone/staging copy `.env.example`, hoặc rotate key thành chuỗi rỗng, hoặc deploy image trước khi pin key. `nest start` chết. `/health` down. Grade/thanh toán/auth đi theo. Không có degrade “rewrite off, grading on”.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-01-start.md:29,64,77,85`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-03-docs-env-and-operator-smoke.md:29`; `apps/api/.env.example:20-24`; `apps/api/src/writing-questions/learning-content-openai-runtime.ts:39-42`; `apps/api/src/grading/grading-rewrite.service.ts:42-47`; `docs/deployment-guide.md:114-116`
- **Suggested fix:** Đừng throw ở constructor rewrite. Fail ở call site text-miss (503 rewrite, grade vẫn sống). Phase 3 được phép đổi default: comment-out official URL hoặc bỏ dòng `LEARNING_CONTENT_API_KEY=` rỗng kề official host.

---

## Finding 3: Dedicated-key gate chỉ presence — paste `OPENAI_API_KEY` vẫn “dedicated”

- **Severity:** High
- **Location:** Phase 1 Security Considerations; plan.md lock #6
- **Flaw:** Sau khi `isOfficialDeepSeekHost && !dedicatedKey` throw, `apiKey = dedicatedKey || OPENAI_API_KEY`. Không so hai secret. `.env.example` để `LEARNING_CONTENT_API_KEY=` trống ngay dưới official URL. Operator copy `sk-xxx` từ `OPENAI_API_KEY` để “pin key” đúng response Finding 2 → helper accept → đúng lock #6 “dedicated” nhưng wire cùng secret grading sang DeepSeek. Phase 2 chỉ assert throw khi thiếu key, không assert inequality.
- **Failure scenario:** Prod DeepSeek host + `LEARNING_CONTENT_API_KEY=$OPENAI_API_KEY`. Mọi text rewrite (và 3 learning surface) exfil OpenAI secret. DeepSeek 401/log/support ticket chứa Bearer. Rotate OpenAI không đủ nếu bản copy còn ở DeepSeek side.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md:47`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-01-start.md:90`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-02-tests-for-rewrite-model-routing.md:23`; `apps/api/src/writing-questions/learning-content-openai-runtime.ts:39-45`; `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts:101-107`; `apps/api/.env.example:10,22-24`
- **Suggested fix:** Official host: require dedicated key **và** `dedicatedKey !== openaiKey`. Test: hai key giống nhau → throw. `.env.example` không gợi ý dán cùng `sk-xxx`.

---

## Finding 4: Env mixup — DeepSeek key đi `OPENAI_BASE_URL`; OpenAI key đi host “custom”

- **Severity:** High
- **Location:** Phase 1 Success Criteria boot-with-OPENAI-only; Phase 3 rollback chỉ ghim model
- **Flaw:** `baseURL = LEARNING_CONTENT_BASE_URL || OPENAI_BASE_URL`; `apiKey = dedicatedKey || OPENAI_API_KEY`. Dedicated key **luôn** thắng dù host không phải DeepSeek. Unset/typo `LEARNING_CONTENT_BASE_URL` + còn `LEARNING_CONTENT_API_KEY` → secret DeepSeek gửi wokushop/`api.openai.com`. Ngược lại: host unofficial (kể DeepSeek-compatible proxy / IP) + không dedicated key → `OPENAI_API_KEY` đi host đó. Phase 3 rollback: `LEARNING_CONTENT_MODEL=gpt-5.6-luna` (không unset) — không nói cặp URL/key. P1 success còn document đường “chỉ OPENAI_API_KEY nếu host không official”.
- **Failure scenario:** (1) Rollback/typo bỏ `LEARNING_CONTENT_BASE_URL`, key DeepSeek còn — Flash/luna + `sk-deepseek` đi wokushop. (2) `LEARNING_CONTENT_BASE_URL=https://<deepseek-ip>` hoặc proxy — `OPENAI_API_KEY` ròi vì official=false. Rewrite volume (mọi cache-miss) làm lỗ lớn hơn 3 learning surface.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-01-start.md:77`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-03-docs-env-and-operator-smoke.md:29,81-84`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md:42,94`; `apps/api/src/writing-questions/learning-content-openai-runtime.ts:38-50`; `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts:34-38,57-64`
- **Suggested fix:** Cấm fallback chéo: nếu `LEARNING_CONTENT_API_KEY` set thì `LEARNING_CONTENT_BASE_URL` bắt buộc; nếu text rewrite nhắm DeepSeek thì không inherit `OPENAI_BASE_URL`. Rollback docs: cặp model+url+key, không chỉ model.

---

## Finding 5: `dataUrl` đến 5MB lọc qua flatten / unofficial `image_url`

- **Severity:** High
- **Location:** Phase 1 lock #2 + Architecture `verified_visual + dataUrl`; Phase 2 “không image_url” chỉ official/unverifiable
- **Flaw:** `resolveGradingRewriteSource` gán `imageUrl: visual.dataUrl` (`data:<mime>;base64,...`, tối đa 5MB). Lock #2 chỉ cấm `image_url` trên official Flash. Adapter unofficial **giữ nguyên** `messages` (kể `image_url`). Official flatten `serializeUntrustedWritingData('image-url', url)` nhét **toàn bộ** data-URI vào string prompt — escape chỉ `&<>`, không cắt base64. P1 step 4: text = `buildLearningContentCompletionParams`. Nếu cook gộp `userContent` (có image) vào adapter, hoặc `hasVisual` lệch client (factory test **cùng một mock** cho `openai` và `visionOpenai`), pixel đề thi YouPass/CMS đi DeepSeek/wokushop. P2 unofficial chỉ assert `max_completion_tokens`, không assert cấm `data:image` trên text client.
- **Failure scenario:** T1 `verified_visual` + dispatch nhầm text runtime (cùng mock / `task===task1` / unofficial fallback). Official: 400 hoặc prompt chứa megabyte base64. Unofficial: `image_url` dataUrl POST thẳng. Ảnh đề thi + PII learner đi third party. Quota vẫn giữ nếu provider đã start (Finding 6).
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md:43-44`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-01-start.md:36-39,65-66,84`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-02-tests-for-rewrite-model-routing.md:24-26`; `apps/api/src/grading/grading-rewrite-source.ts:51-55`; `apps/api/src/grading/question-visual-content-identity.ts:7,77-80`; `apps/api/src/writing-questions/learning-content-completion-params.ts:33-35,55-73`; `apps/api/src/ielts-writing-framework/ielts-writing-framework.ts:63-66`; `apps/api/src/grading/grading-rewrite-generation.ts:88-119`; `apps/api/src/grading/grading-rewrite.service.test.ts:951-953`
- **Suggested fix:** Text path: cấm `image_url` và `data:` trong messages trước khi `create()`. Visual path: chỉ `visionOpenai`. Test fail nếu text client nhận `data:image`. Không bao giờ flatten data-URI thành string. Hai mock tách bắt buộc (P2 đã nói — chưa đủ nếu production không assert).

---

## Finding 6: Lock #7 giữ quota — Flash 400 / JSON fail đốt slot; rewrite auto-fetch

- **Severity:** High
- **Location:** Phase 1 lock #7 “không đổi quota”; Phase 2 không test refund
- **Flaw:** `POST /grading/:id/rewrite` đeo `TierAwareQuotaGuard`, default cost 1, free 3/ngày. UI `shouldFetchRewrite` = có `submissionId` và chưa đủ cache → tự gọi sau mọi grade. `RewriteGenerationException` set `providerStarted: true` trừ khi `ValidatedWritingGenerationError` nói ngược → controller **không** `releaseReservedQuota`. Official Flash + `image_url` = 400 (lock #2). Empty-JSON bug (plan dựa initial+1). Cùng `LEARNING_CONTENT_API_KEY` với 3 learning surface — rewrite storm / 429 DeepSeek làm chết guide/colloc/essay. Lock #7 cấm sửa quota.
- **Failure scenario:** User free grade (1 slot) → UI auto rewrite. Dispatch nhầm hoặc Flash JSON rỗng 2 lần → 500, slot không hoàn. Refresh: cache vẫn miss → đốt slot thứ 3. Hết ngày. Attacker với account free lặp miss (metadata incomplete, lock #5 cache không đọc model) đốt DeepSeek TPM chung → admin generate 429.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/plan.md:46-48`; `apps/api/src/grading/grading.controller.ts:336-348`; `apps/api/src/quota/quota.guard.ts:24`; `apps/api/src/quota/quota.constants.ts:1-4`; `apps/api/src/throttle/tier-aware-quota.guard.ts:38-46`; `apps/api/src/grading/grading-rewrite.service.ts:138-141`; `apps/web/src/app/components/grading-rewrite-section-display-model.ts:66-70`; `apps/web/src/app/components/grading-full-essay-rewrite-section.tsx:59-61`
- **Suggested fix:** Rewrite cache-miss không đốt grading slot (cost 0) hoặc gộp vào grade. Refund khi `providerStarted` nhưng response 400/empty-JSON. Tách key/rate-limit rewrite khỏi learning (lock #1 cấm `REWRITE_*` — đây là lý do lock sai). Circuit-break DeepSeek 429.

---

## Finding 7: Official host không bắt TLS — dedicated key đi HTTP

- **Severity:** Medium
- **Location:** Phase 1 Security “`LEARNING_CONTENT_BASE_URL` là operator env”
- **Flaw:** `http://api.deepseek.com` → hostname match → official=true → đòi dedicated key rồi SDK gửi Bearer qua HTTP. Không check `protocol`. Plan coi URL là operator-only nên không validate. `.env.example` dùng https; một typo `http://` vẫn boot nếu có key.
- **Failure scenario:** `LEARNING_CONTENT_BASE_URL=http://api.deepseek.com`. Rewrite + learning đưa `LEARNING_CONTENT_API_KEY` plaintext. MITM máy chủ/VPS proxy lấy key.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-01-start.md:90`; `apps/api/src/writing-questions/learning-content-openai-runtime.ts:14-21,41-45`; `apps/api/src/writing-questions/learning-content-openai-runtime.test.ts:18-21` (không có case `http://`)
- **Suggested fix:** Official chỉ khi `https:` + hostname chuẩn hóa. `http://api.deepseek.com` → throw. Test Phase 2.

---

## Finding 8: Phase 3 smoke `GET /models` + Bearer; Phase 2 không đóng host/key/TLS

- **Severity:** Medium
- **Location:** Phase 3 Implementation step 2 + Security; Phase 2 Success “official key-gate”
- **Flaw:** P3 viết lại smoke: `GET {LEARNING_CONTENT_BASE_URL}/models` “thấy Flash”. `docs/deployment-guide.md` đã đòi “learning Bearer key”. Security P3 chỉ “không paste key vào ticket” — bước smoke vẫn là lệnh cần secret. P2 key-gate không cover trailing-dot, `http://`, key trùng `OPENAI_API_KEY`, hay `data:image` trên text client. Factory hiện tại `get('OPENAI_API_KEY')='test-key'` còn lại `undefined` — nuốt official URL; P2 cảnh `get() => 'test-value'` nhưng factory thật khác shape.
- **Failure scenario:** Operator paste Bearer vào issue để chứng minh smoke (a). Test xanh trong khi Finding 1/3/5/7 vẫn mở.
- **Evidence:** `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-03-docs-env-and-operator-smoke.md:32,90`; `plans/260823-1647-rewrite-after-grade-uses-deepseek/phase-02-tests-for-rewrite-model-routing.md:23,31,70,88`; `docs/deployment-guide.md:162`; `apps/api/src/grading/grading-rewrite.service.test.ts:951-953`
- **Suggested fix:** Smoke không curl có Bearer trong docs; dùng usage log model name. Phase 2 thêm 4 case host/TLS/key-inequality/no-dataUrl. Document factory map từng key, không generic default.

---

## Contract verification

| Claim | Plan | Code | Result |
|---|---|---|---|
| Không gửi `OPENAI_API_KEY` sang DeepSeek | lock #6, P1 Security | hostname exact; fallback `OPENAI_API_KEY` khi official=false | **Vỡ** trailing-dot / IP / proxy |
| Dedicated `LEARNING_CONTENT_API_KEY` | lock #6 | presence-only | **Vỡ** nếu hai key trùng |
| API vẫn boot với `OPENAI_API_KEY` | P1 success | official+empty key throw; `.env.example` official+empty | **Mâu thuẫn** default env |
| Không `image_url` lên Flash | lock #2 | unofficial giữ image; flatten nhét data-URI | **Hở** unofficial + gộp adapter |
| Không đổi quota | lock #7 | rewrite cost 1 + auto-fetch + no refund | **Giữ lỗ** đốt slot |
| Cache không đọc model | lock #5 | incomplete metadata → regen DeepSeek | **Mở** đường đốt lại |

## Recommended actions

1. Siết `isOfficialDeepSeekHost` (FQDN, https-only) + key inequality trước khi cook reuse helper.
2. Đổi constructor throw → request-scoped fail; sửa `.env.example` official+empty.
3. Cấm fallback chéo URL/key; cấm `data:` / `image_url` trên text client.
4. Tách quota/rate-limit rewrite khỏi grading slot và khỏi learning key, hoặc đảo lock #1/#7.

Status: DONE_WITH_CONCERNS
Summary: Lock #6 là claim. Trailing-dot/HTTP/key-trùng exfil `OPENAI_API_KEY`. Constructor throw + `.env.example` là boot DoS. `dataUrl` và quota auto-fetch không được chặn.
Concerns/Blockers: Finding 1–6 block cook như viết. Vá host check + constructor + quota/dataUrl trước phase 1.
