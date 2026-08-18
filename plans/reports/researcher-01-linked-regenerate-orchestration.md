# Researcher: linked regen 3 tab (G+C+E)

**Date:** 2026-08-17  
**Scope:** 1 action trên `/admin/questions/$questionId` section "Nội dung học (cache)" — regen writing guide + collocations + sample essay, data linked.  
**Không implement.**  
**Nguồn:** code + plan 260815 + Caddy official + scout `plans/reports/scout-linked-3tab-regenerate.md`.

## Verdict

**Chọn A — client sequential 3 POST hiện có, `?force=true`, thứ tự G → C → E.**

Không chọn B (mega POST). Không chọn C (chỉ essay + auto-deps). Không giữ per-surface-only.

**Force:** nút linked **luôn force 3 surface**. Skip-if-current = no-op / lệch Task 1 visualType. Nút per-tab giữ no-force (plan 260815).

**Proxy timeout:** không tìm thấy. Finding 9 đúng. Claim ~100s ở 260815 là giả định, không có trong repo.

---

## Context (verified)

| Fact | Evidence |
|---|---|
| 3 POST riêng, `@Throttle` 2/60s, `force==='true'` | `admin-writing-questions.controller.ts:61,312-392` |
| Essay admin **409** nếu G/C không `validity==='current'` | `:401-413` + `ESSAY_DEPS_MESSAGE` `:63` |
| `generateOnDemand` auto-deps **không** forward `force` | `sample-essay-framework.service.ts:187-196` |
| C fail bị nuốt; essay chạy không collocation anchor | `:198-203` |
| `sourceHash` = prompt + digest(G) + digest(C) | `sample-source-identity.ts:32-42` |
| UI client **không** gửi `force` | `api-client.ts:812-852` |
| 3 mutation rời; `generateBusy` OR 3 pending | `use-admin-question-mutations.ts:212-246`; `admin-question-learning-surfaces.tsx:29-74` |
| CLI prewarm đã G→C→E, skip cache, **cấm** `NODE_ENV=production` | `learning-content-prewarm.service.ts:107-177`; README prewarm |
| Task 1 collocations đọc `visualType` từ guide | scout + `collocation.service.ts` `buildTask1TypeGuidance` |
| 260815: 1 surface / HTTP; cấm mega-endpoint / "Tạo tất cả" / essay tự deps ~90-120s | `plans/260815-0911-.../plan.md:57,92-93` + Finding 8–9 |

`authFetch` = `fetch` trần, **không** `AbortSignal.timeout` (`api-client.ts:31-38`).  
`main.ts` không set HTTP server timeout.

---

## Timeout — re-verify Finding 9

| Layer | Timeout request? | Source |
|---|---|---|
| Nest listen | Không | `apps/api/src/main.ts:31-32` |
| Admin generate handler | Không | controller 312-392 |
| OpenAI **per call** (essay/guide dùng `createGradingOpenAiClient`) | **120s** + `maxRetries: 1` | `grading-openai-runtime.ts:3-9,34-40` |
| Essay attempts | `initial` + `repair` | `validated-writing-generation.ts:58` |
| Web `authFetch` | Không | `api-client.ts:31-38` |
| Compose | Chỉ healthcheck `timeout: 5s` | `deploy/vps-docker-compose.yml:15,27` |
| Caddyfile trong docs | `reverse_proxy localhost:9001` — **0** `read_timeout` / `response_header_timeout` | `docs/deployment-guide.md:306-311` |
| Runbook | Caddy host:port, không timeout | `docs/docker-hub-vps-deploy-runbook.md:17` |
| Caddy official `transport http` | `response_header_timeout` / `read_timeout` / `write_timeout` = **No timeout**; `dial_timeout` 3s | https://caddyserver.com/docs/caddyfile/directives/reverse_proxy |
| Nginx | Không dùng trên API path | runbook + deploy |
| Cloudflare 100s | **Không** thấy trên API. Web = CF Pages (static). API = Caddy + Let's Encrypt trên VPS | `deployment-guide.md:7,280-318` |

**Kết luận:** không có production proxy timeout trong repo/docs. 260815 "vượt proxy ~100s" **không verified**. Finding 9 giữ.

**Vẫn ràng buộc wall-clock:** 1 surface essay worst-case lý thuyết 2 attempts × (120s + 1 retry) ≫ 1 phút. UI copy `~15–60s` / surface (`phase-05`). 3 surface **trong 1 HTTP** = 45–180s typical, phút nếu repair. `remove-watermark` đã có toast "client timeout ≠ server fail" (`use-admin-question-mutations.ts:36-45`) — đừng thêm 1 request dài nữa.

Live VPS Caddyfile **không** đọc được từ repo (docs = example). CF orange-cloud trên `api.writebuddy.io.vn` **không** confirm.

---

## Throttle 2/60s

`@Throttle({ default: { limit: 2, ttl: 60000 } })` override named `default` (global 60/60s ở `app.module.ts:41-45`).

Tracker mặc định = `req.ip`. Không custom `getTracker` (`throttler.guard.js:141-143`). Plan "per userId" **sai** — IP.

Key = `sha256(Class-handler-name-tracker)` (`throttler.guard.js:148-150`). **3 handler = 3 bucket.**

Scope-auditor Finding 8 ("2 slot/phút cho cả 3 surface") **sai** với `@nestjs/throttler@6.5.0`.

| Approach | Hits | 429? |
|---|---|---|
| A: 1 chain G→C→E | 1 / handler | Không. Chain 2 lần/60s vẫn OK; lần 3 cùng handler → 429 |
| B: 1 POST mới | 1 | Không (trừ double-click) |
| C: 1 essay POST | 1 | Không — nhưng không regen G/C |

Dedupe `inFlight` process-local (1 replica prod). Không fleet-wide.

---

## Trade-off matrix

| Dim | A client 3 POST + force | B server bundle POST | C 1 essay POST + auto-deps |
|---|---|---|---|
| Timeout HTTP | 1 surface / request. An toàn nhất dù live Caddy/CF khác docs | 3 AI tuần tự 1 connection. Typical 45–180s. Worst OpenAI 120s×retry×2×3 | 1 request; lạnh có thể G+C+E trong `generateOnDemand` (90–120s+) **nếu** tới được service |
| Throttle | 3 bucket, 1 hit. OK | 1 hit. OK | 1 hit. OK |
| Partial fail | Stop tại bước fail. G mới giữ. Toast step. Resume từ fail | Cần status 3 bước hoặc all-or-nothing (rollback không hoàn tiền AI) | C fail nuốt → essay không C. G fail throw. Không partial rõ |
| Spend | 3 AI nếu force đủ. Retry sai = double G | 3 AI. Retry cả bundle dễ đốt lại G | 1 essay; G/C skip nếu cache. **Không** 3 tab mới |
| Linkage `sourceHash` | Có **nếu** G persist → C persist → E hash re-read | Có nếu handler G→C→E sau persist, không `allSettled` nuốt C | **Không.** `depOptions` bỏ `force` (`:187-196`). Hash neo G/C cũ |
| Fit stack | Reuse 3 POST + `invalidateAllSurfaces` + `generateBusy`. 0 contract mới | Contract + test + guard-wiring. Trùng CLI prewarm trên HTTP | Đụng `assertEssayDependenciesCurrent` — admin **không bao giờ** vào auto-deps nếu G/C stale/empty |
| Complexity | Thấp: 1 mutation web | Cao: API mới | Thấp code, **sai product** |
| Adoption | Throttler ổn; UI confirm 3 spend | Đảo 260815 "1 surface/HTTP". Timeout giả đã gỡ nhưng wall-clock thật còn | Trông gọn, fail silent |

---

## A — client sequential 3 POST

**Cách:** nút section "Tạo lại cả 3" → confirm 3 AI → `POST .../generate-writing-guide?force=true` → `generate-collocations?force=true` → `generate-sample-essay?force=true`. Abort khi fail. `invalidateAllSurfaces` mỗi bước / cuối (hook đã invalidate onError).

**Vì sao G trước C:** Task 1 collocations neo `visualType` guide. Parallel G∥C = C cũ + G mới.

**Vì sao E sau, có force:** sau force G+C, essay hash stale → no-force E cũng miss. Vẫn gửi `force=true` trên E: `$unset` entry (`sample-essay-framework.service.ts:174-178`) rồi CAS sạch. **Deps trong E không force** → reuse G+C vừa ghi, **không** đốt G/C lần 2.

**Timeout:** mỗi hop = 1 surface. Khớp 260815. Proxy ~100s (nếu live khác docs) vẫn chịu được 1 surface.

**Throttle:** 3 handler khác nhau. 1 chain không 429.

**Partial:** G OK + C fail → G mới, C cũ, E chưa chạy, essay stale vs G mới. Public GET essay có thể lazy-spend. Toast: "Dừng ở collocations. Essay chưa tạo." Retry: **resume C→E**, đừng force lại G.

**Spend:** 3 model (essay có thể +repair). Confirm bắt buộc.

**Linkage:** `createSampleSourceHash` sau re-read (`:204-207,225`). Đủ nếu 3 POST 200.

**Rủi ro:** client quên `force` → no-op surface current (scout). Essay lẻ 409 nếu bấm E trước — chain không làm vậy. Token Clerk: mỗi `getAuthHeaders()` mới, OK.

---

## B — server bundle POST

**Cách:** `POST /admin/questions/:id/generate-learning-content` nội bộ force G→C→E. 1 throttle. Trả `{ guide, collocations, essay, failedAt? }`.

**Pros:** 1 hop; không 409 mid-chain; server lock thứ tự; dễ audit.

**Cons:**

1. 3 AI / 1 HTTP. Typical 45–180s. OpenAI 120s/call + retry + repair. Dài hơn `remove-watermark` toast-ambiguity.
2. Finding 9 gỡ blocker 100s **trên giấy**. Live Caddy/CF vẫn unknown. B phụ thuộc giả định "proxy vô hạn".
3. Progress kém (1 spinner). Fail giữa: client không biết bước nào trừ contract mới.
4. Trùng CLI prewarm (`learning-content-prewarm.service.ts:156-177`) — CLI cấm prod. HTTP bundle = bản admin của CLI. Scope lớn hơn user cần.
5. 260815 cố ý 1 surface/HTTP (`plan.md:57`). User muốn linked action — A đủ, không cần đảo sync model.

**Khi nào B thắng:** job/SSE + progress + resume server-side. Ngoài scope.

---

## C — 1 essay POST + `generateOnDemand` auto-deps

**Loại.** Không thỏa "regen ALL 3 tab linked".

1. Admin **chặn trước** service: `assertEssayDependenciesCurrent` (`:373,401-413`). G/C empty/stale → 409. Auto-deps không chạy.
2. Nếu bỏ assert: `depOptions` **không** `force` (`:187-196`). G/C current → skip. Chỉ essay mới. Hash neo G/C cũ.
3. C reject → `console.warn`, essay không collocation (`:198-203`). `digestCachedSurface` absent ≠ có C (`sample-source-identity.ts:27-29`). Linkage gãy.
4. `force` essay chỉ `$unset` essay (`:174-178`), không force deps.

C = "tạo essay nếu deps đã current". Đã có nút tab Bài mẫu.

---

## Force vs skip

| Nút | Force? |
|---|---|
| Per-tab "Tạo theo framework" (empty / version-miss) | **Không** — 260815; natural miss |
| Per-tab stale | **Không** (hiện tại). Giữ |
| **Linked "Tạo lại cả 3"** | **Luôn `force=true` cả 3** |

Skip-if-current trên nút linked:

- 3 tab current → no-op. Admin tưởng đã reroll.
- G current + C stale → C mới + E hash G cũ. Task 1 visualType có thể lệch guide mới chưa gen.
- User xin **full 3-tab regen** để data linked → skip trái intent.

Prewarm skip cache = inventory, khác QC reroll.

---

## Ranked recommendation

| # | Approach | Dùng? |
|---|---|---|
| **1** | **A** + `?force=true` G→C→E | **Có** |
| 2 | B mega POST | Không — trừ sau này job/SSE |
| 3 | C essay-only auto-deps | Cấm |

**Implement (gợi ý, không làm trong report):**

1. `api-client`: `force?: boolean` → `?force=true`.
2. Hook `regenerateAllLearningContentMutation`: sequential 3 fn + force; toast step; onError invalidate prefix (đã có).
3. `AdminQuestionLearningSurfaces`: 1 nút section + confirm 3 AI. Giữ 3 nút tab no-force.
4. Resume từ bước fail (đừng force lại bước 200).
5. Essay tab: linked không cần `depsReady`; nút E lẻ vẫn disable khi !deps.
6. Test: mid-chain fail; force không no-op; E sau G+C `sourceHash` = digest G+C mới; 3 POST ≠ 429.

**Không** thêm endpoint. **Không** gọi một mình `generateOnDemand`.

---

## Adoption risk

| Item | Note |
|---|---|
| Maturity | A = 3 route đã ship + throttle đã gắn |
| Community | N/A (app code) |
| Breaking | Không. Thêm nút + query đã có |
| Abandon | Thấp |
| 260815 đảo? | Chỉ đảo "Tạo tất cả out-of-scope". **Không** đảo 1-surface/HTTP |
| Spend | 3 AI / click. Confirm. Published: public lazy essay nếu dừng giữa G và E |

---

## Architectural fit

Vite admin + TanStack Query. `generateBusy` đã khóa 3 tab (`admin-question-learning-surfaces.tsx:29-32`). `invalidateAllSurfaces` (`use-admin-question-mutations.ts:95-100`) đủ. API verb-route giữ nguyên. CLI prewarm = fleet, không thay admin 1-question.

KISS/DRY: orchestrate client, reuse service. YAGNI: không bundle, không queue.

---

## Limitations

- Không đọc live `/etc/caddy/Caddyfile` hay DNS CF orange-cloud.
- Không đo latency prod 3 surface (chỉ UI 15–60s + OpenAI 120s).
- Không audit token $ / model (gpt-5.6-luna comment vs default gpt-4o-mini).
- Throttler: đọc `throttler.guard.js` v6.5.0 trong pnpm store, không chạy integration 429.
- Scout `scout-linked-3tab-regenerate.md` không chọn A vs B; report này chọn A sau khi re-verify timeout.

---

## Unresolved

1. Live VPS Caddy có timeout thủ công không? (docs example = không)
2. `api.writebuddy.io.vn` có CF proxy 100s không?
3. Copy nút linked vs per-tab; confirm có liệt kê 3 spend không? (UX, ngoài rank kỹ thuật)
4. Resume-from-fail vs luôn force lại 3 — recommend resume; product confirm nếu muốn đơn giản hơn.

---

Status: DONE  
Summary: Chọn A (3 POST hiện có + force G→C→E). Repo/docs/Caddy official không có proxy timeout; mega-endpoint 260815 bác vì ~100s là giả định. C không regen 3 tab (409 deps + deps không force).  
Concerns/Blockers: Live Caddy/CF chưa inspect. Nút linked phải gửi `force=true` nếu không sẽ no-op.
