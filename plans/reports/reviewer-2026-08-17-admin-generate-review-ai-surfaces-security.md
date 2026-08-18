# Reviewer — Security Adversary + Fact Checker

Plan: `plans/260815-0911-admin-generate-review-ai-surfaces-before-publish/`
HEAD worktree: develop + plan edits only
Date: 2026-08-17
Role: Fact Checker / Security Adversary
Scope: plan quality vs live code. No lint/build/test.

## Scope
- Files: plan.md + phase-01..06
- Focus: AdminGuard + throttle paid POST; force spend loops; operatorUserId; import WritingQuestionsModule vs 0-AI GET; draft leak to public GET
- Scout findings: public GET is unauthenticated get-or-generate; essay generate always pulls G+C; Admin GET isolation is comment + no WQ import; statusMutation no onError invalidate; essay tab missing `status`; AdminWritingQuestionDocument already has cache fields; no `@Throttle` in api src; no trust proxy; usage log hardcoded `system`

## Overall Assessment
Plan ship được API generate draft, nhưng trust-boundary paid spend thủng ở 3 chỗ: (1) essay empty button = mega 3-AI call Finding 8 đã cấm; (2) POST generate không reject archived/status; (3) throttle IP-only + force bypass in-flight. Import WQ module + bước "tạm 404 GET" đe dọa GET 0-AI đã ship. Citation Session 2 không sạch — vài dòng then-chốt FAILED.

## Fact-check (sample)

| Claim | Result | Evidence |
|---|---|---|
| GET 3 surface 200+validity | VERIFIED | `admin-writing-questions.controller.ts:135-148` |
| CollocationService chưa export | VERIFIED | `writing-questions.module.ts:22` |
| AdminModule cấm import WQ | VERIFIED | `admin.module.ts:26-31` |
| Controller `@UseGuards(AuthGuard, AdminGuard)` | VERIFIED | `admin-writing-questions.controller.ts:60-61` |
| AdminGuard + `ADMIN_USER_IDS` fail-closed | VERIFIED | `admin.guard.ts:16-28`, `admin-user-ids.ts:5-8` |
| `@UserId()` đã có trên controller | VERIFIED | `admin-writing-questions.controller.ts:94`, `user-id.decorator.ts:4-8` |
| Guide filter :93-96, :133-136, write :347-349 | VERIFIED | `writing-guide.service.ts` |
| Collocation filter :72-75, :111-114, :126-127, write :169-171 | VERIFIED | `collocation.service.ts` |
| Essay :29-32; fw :140 + :165; CAS :236-248 | VERIFIED | `sample-essay.service.ts`, `sample-essay-framework.service.ts` |
| Prewarm/public published-only | VERIFIED | `learning-content-prewarm.service.ts:187`, `writing-questions.service.ts:37,75` |
| `hasCollocations` pin version+parse | VERIFIED | `collocation.service.ts:81-89` |
| Essay CAS test ~:495-572 | VERIFIED | `sample-essay-framework.service.test.ts:490-574` |
| invalidateSurfaces :84-90 | VERIFIED | `use-admin-question-mutations.ts:84-90` |
| Watermark onError invalidate :140-143 | VERIFIED | `use-admin-question-mutations.ts:140-143` |
| `submissionCount` contracts :56-58 | VERIFIED | `admin-writing-questions-contracts.ts:56-58` |
| Flags `has*` chưa có | VERIFIED | `admin-writing-questions-contracts.ts:30-45` |
| Essay tab thiếu `status` | VERIFIED | `admin-question-learning-surfaces.tsx:45-47` |
| Global throttle 60/min | VERIFIED | `app.module.ts:41-46,72-75` |
| Collocation in-flight Map đã có | VERIFIED | `collocation.service.ts:46,146-155` |
| Usage log `'system'` | VERIFIED (dòng khác plan) | guide `:328`, colloc `:213,:229`, essay `:210` |
| Legacy GET `validity: 'legacy'` | VERIFIED | `admin-question-learning-content.service.ts:115-121` |
| Public GET 3 surface = get-or-generate, 0 auth | VERIFIED | `writing-questions.controller.ts:54-99` |
| T1 public fallback cần figure-lint | VERIFIED | `sample-essay.service.ts:43-46,64-76` |
| Precedent remove-watermark `:207` | FAILED | line 207 = `update()`; POST ở `:292` |
| Usage log sites phase-01 `:298` / `:97,116` / `:168` | FAILED | xem dòng thật ở trên |
| `toResponse` `:477` | FAILED | `admin-writing-questions.service.ts:561` |
| `AdminWritingQuestionDocument` `:57-79` thiếu 3 cache fields | FAILED | type ở `:69-102`; cache fields **đã có** `:95-101` |
| Sort `createdAt` `:152` | FAILED | sort ở `:175`; `:152` = log index error |
| Phase 3 watermark/status onError `:84-91` | FAILED | `:84-91` = `invalidateSurfaces`; status `onError` `:100` **không** invalidate |
| "260817 đã thêm phần lớn" status onError invalidate | FAILED | `use-admin-question-mutations.ts:97-100` |
| plan.md "throttle 6 route mới" | FAILED | phase-02 chỉ 3 POST; GET đã ship |
| remove-watermark controller `:207` (phase-02) | FAILED | `:292` |
| plan.md overview filter `:22,91-94,128-131,317` | FAILED | stale Aug 15; Session 2 không sửa overview |
| `req.userId` pattern trên admin generate | FAILED | admin dùng `@UserId()`; `req.userId` = onboarding |
| Timeout config không tồn tại trong `apps/api/src` | VERIFIED | `main.ts` không set timeout; grep timeout config trống |

---

## Finding 1: Essay empty-state POST = mega 3-AI spend (Finding 8 regress)

- **Severity:** Critical
- **Location:** Phase 5, section "Placement"; Phase 1 step 4; Phase 2 Risk
- **Flaw:** Phase 5 bắt nút "Tạo lại" trên essay **empty**. `generateOnDemand` luôn `Promise.allSettled` guide + collocations. Phase 1 explicit: deps inherit `allowUnpublished`. Phase 3 đã **xóa** "Tạo tất cả" tuần tự vì Finding 8 (90-120s / proxy). Phase 5 đưa lại đúng path đó, một click, một HTTP request.
- **Failure scenario:** Admin mở draft chưa từng generate → tab Bài mẫu empty → confirm → 1 POST `generate-sample-essay` đốt 3 model call (guide 12k + colloc 6k + essay 8k tokens), 90-120s, proxy 504. FE invalidate + click lại (throttle còn 1 slot) = double spend. G/C empty **không** có nút riêng → đây là happy-path generate đầu tiên.
- **Evidence:** `apps/api/src/writing-questions/sample-essay-framework.service.ts:152-154`
- **Suggested fix:** Essay POST 409 nếu guide/collocations chưa current. FE: empty G/C có nút generate riêng; essay empty chỉ enable khi deps warm. Cấm inherit generate deps trong cùng request admin.

## Finding 2: Paid POST không reject archived; `allowUnpublished` bỏ mọi `status`

- **Severity:** Critical
- **Location:** Phase 2 Requirements "Guard"; Phase 1 Architecture filter
- **Flaw:** Trust boundary chỉ `AuthGuard+AdminGuard`. Filter khi `allowUnpublished`:

  `{ _id }` — không `status`. Archived/draft/published đều spend. Phase 5 disable UI archived; API mới là biên. `setStatus` đã cho archived→published.
- **Failure scenario:** Token admin lọt. Script `POST .../generate-*?force=true` trên mọi archived. 2 req/phút/route × 3 route. Unarchive/publish sau đó serve cache đã đốt. Soft-delete không bảo vệ spend.
- **Evidence:** `apps/api/src/admin/admin-writing-questions.service.ts:518-526`
- **Suggested fix:** Service/controller reject `archived` (409). Write filter `status: { $in: ['draft','published'] }` kể cả khi `allowUnpublished`. Test: archived POST không gọi OpenAI.

## Finding 3: Throttle IP-only 2/60s không chặn force loop theo user/question

- **Severity:** High
- **Location:** Phase 2 Non-functional "Throttle riêng (Finding 13)"
- **Flaw:** `@Throttle({ default: { limit: 2, ttl: 60000 } })` — tracker mặc định Nest = `req.ip`. Không `getTracker` userId. Không cooldown theo questionId. `force` bypass in-flight (phase 1). Codebase **không** có `@Throttle` nào. `main.ts` không `trust proxy`. `THROTTLE_LIMIT` env vẫn 60 cho route khác.
- **Failure scenario:** Token admin + IP rotate (hoặc X-Forwarded-For nếu sau này bật trust proxy) → 2 force/phút/IP hết hiệu lực. Cùng IP: 2 guide + 2 colloc + 2 essay/phút; mỗi essay cold = +2 AI nội bộ (Finding 1) ≈ 10 completion/phút. Audit `'system'` nếu miss `operatorUserId`.
- **Evidence:** `apps/api/src/app.module.ts:41-46`
- **Suggested fix:** Tracker = `userId` (sau AdminGuard). Ceiling theo `questionId` (1 force/5 phút). Log + metric spend. Không dựa IP.

## Finding 4: Import WritingQuestionsModule phá isolation GET 0-AI; step 3 còn "tạm 404"

- **Severity:** High
- **Location:** Phase 2 Requirements "Module wiring"; Implementation step 3
- **Flaw:** GET 260817 cố ý **không** import WQ module vì 3 service construct OpenAI lúc inject. Comment service: "no getOrGenerate* anywhere". Phase 2 import module để POST — GET và generate chung DI graph. Step 3 vẫn: "GET 260817 chưa merge → tạm 404 not implemented". GET **đã** ship `:135-148`. Cook làm theo step 3 có thể thay 0-AI GET bằng stub 404 hoặc `getOrGenerate(..., {allowUnpublished:true})` → GET admin thành paid spend.
- **Failure scenario:** Admin mở 3 tab edit = 3 GET. Nếu rewire generate: mỗi F5 đốt token, draft content generate ngầm. Hoặc cook xóa GET 200+validity → edit page gãy, operator chuyển sang public GET (unauth generate) để "xem".
- **Evidence:** `apps/api/src/admin/admin.module.ts:26-31`
- **Suggested fix:** Xóa step 3 404. Giữ `AdminQuestionLearningContentService` MONGO-only. Test: GET handlers không inject `*Service` AI; spy OpenAI 0 call trên GET. Comment module: POST được import; GET/PATCH cấm gọi generate.

## Finding 5: `hasSampleEssay` legacy bỏ T1 figure-lint → badge ✓, public vẫn spend

- **Severity:** High
- **Location:** Phase 1 Requirements flags `hasSampleEssay`
- **Flaw:** Flag = current hash+normalize **HOẶC** `legacy sampleEssay` normalize được. Public T1 **không** serve legacy bẩn số liệu — `firstCleanTask1Fallback` cần `isOverviewFreeOfSpecificFigures`. Normalize ≠ public-warm.
- **Failure scenario:** Draft T1 có `sampleEssay` overview chứa `%`/`million`. Badge E ✓. Admin soft-publish (warning không hiện). User `GET /writing-questions/:id/sample-essay` (0 auth) miss fallback → `generateOnDemand` → user chờ + paid. Badge nói "public sẽ không lazy-regen" — sai.
- **Evidence:** `apps/api/src/writing-questions/sample-essay.service.ts:64-76`
- **Suggested fix:** `hasSampleEssay` = đúng predicate public: T1 legacy chỉ true khi figure-lint pass; T2 normalize. Test dirty T1 legacy → flag false.

## Finding 6: `operatorUserId` citation sai + `req.userId` — audit spend sẽ còn `'system'`

- **Severity:** High
- **Location:** Phase 1 step 6; Phase 2 "Spend attribution"
- **Flaw:** Phase 2 bảo lấy `req.userId`. Admin controller đã có `@UserId()`. Onboarding mới đọc `req.userId`. Phase 1 bảo sửa log tại `:298` / `:97,116` / `:168` — **sai dòng**. Thật: guide `:328`, colloc `:213,:229`, essay `:210`. Cook grep theo plan = miss. Default `operatorUserId ?? 'system'` nuốt quên truyền.
- **Failure scenario:** Force loop (Finding 3) ghi `userId: 'system'`. Không biết admin nào đốt. Nếu cook thêm `operatorUserId` query/body "cho test" → spoof attribution.
- **Evidence:** `apps/api/src/writing-questions/writing-guide.service.ts:328`
- **Suggested fix:** Bắt buộc `@UserId()` — cấm query/body. Sửa citation. Test: admin POST log đúng clerk id; thiếu option trên public path vẫn `'system'`.

## Finding 7: Public GET unauthenticated get-or-generate = biên leak draft + spend

- **Severity:** High
- **Location:** Phase 1 Architecture option default; plan.md Goal 5
- **Flaw:** `GET /writing-questions/:id/{writing-guide,collocations,sample-essay}` **không** AuthGuard — miss = paid generate. `allowUnpublished` chỉ an toàn nếu mọi public call site default false **và** đủ filter. Plan không liệt kê `writing-questions.controller.ts` vào "cấm sửa". Một default đảo (`if (options?.allowUnpublished !== false)`) hoặc sót filter → draft ObjectId (URL admin `/admin/questions/$id`, log) trả nội dung unpublished + spend. Test phase 2 "public 404 sau generate" không chặn GET public **bắt đầu** generate draft.
- **Failure scenario:** Cook thread option, sót write/read site (plan từng miss `:165`). Attacker đoán/leak id draft → public GET 200 AI content chưa publish + OpenAI bill. Hoặc publish soft (Finding 5) → visitor đầu trả tiền.
- **Evidence:** `apps/api/src/writing-questions/writing-questions.controller.ts:54-67`
- **Suggested fix:** Phase 1: cấm sửa public controller. Test: `getOrGenerate*(draftId)` không option → null/404, 0 OpenAI. Test: public GET draft sau admin generate vẫn 404. Default `allowUnpublished` fail-closed + type branded admin-only.

## Finding 8: Phase 3 bịa onError invalidate cho publish; timeout = UI draft / server published

- **Severity:** Medium
- **Location:** Phase 3 Non-functional; Related `use-admin-question-mutations.ts`
- **Flaw:** "Invalidate list sau status mutation cả khi lỗi (precedent removeWatermark `:84-91` — 260817 đã thêm phần lớn)". `:84-91` là `invalidateSurfaces`. `statusMutation.onError` **chỉ toast**. List `onTogglePublish` mutate ngay, không confirm (confirm là việc phase 3 thêm).
- **Failure scenario:** Admin confirm publish thiếu surface → proxy timeout → toast lỗi, list còn draft. Server đã `published`. Public GET lazy-generate (0 auth). Operator publish lại / force. Flags stale.
- **Evidence:** `apps/web/src/app/hooks/use-admin-question-mutations.ts:97-100`
- **Suggested fix:** `statusMutation` invalidate onError giống watermark `:140-143`. Đừng viện `:84-91`.

## Finding 9: G/C empty không có generate UI — operator đi API thô / essay mega-path

- **Severity:** Medium
- **Location:** Phase 5 Placement; Phase 3 "không caller generate"; Goal 1
- **Flaw:** Goal 1: generate 3 surface cho draft. Phase 5: G/C nút **stale-only**; empty = `EmptySurfaceAlert` early-return. Copy hiện tại: "Chưa generate (dùng prewarm hoặc plan 196). Plan này không có nút Tạo." Phase 3 cấm nút generate. First-generate G/C = curl `?force=` (không confirm) hoặc essay empty (Finding 1).
- **Failure scenario:** Admin QC draft: tab guide empty, không nút. Gọi POST force bằng devtools, bỏ confirm cascade. Hoặc bấm essay empty → Finding 1.
- **Evidence:** `apps/web/src/app/components/admin-question-learning-guide-tab.tsx:63`
- **Suggested fix:** Empty G/C: nút generate no-force + confirm. Essay empty: disable đến khi G/C current.

---

## Edge Cases (scout)

- `allowUnpublished` write không `status` khớp archived (Finding 2)
- Essay deps `Promise.allSettled`: colloc fail vẫn gen essay; guide fail throw sau khi colloc có thể đã spend (`sample-essay-framework.service.ts:152-162`)
- Collocation serve-stale 200 khi generate fail (`collocation.service.ts:175-191`) — phase 2 chỉ cấm legacy 200 cho **essay**
- Force `$unset` rồi fail → cache mất → public published miss → visitor trả tiền
- In-flight `finally` delete không identity-guard (`writing-guide.service.ts:265-267`) — plan có, bắt buộc test
- `HANDLER_NAMES` guard test phải thêm 3 POST; thiếu = POST không inherit guard nếu cook tách controller
- plan.md success "throttle 6 route mới" → cook 429 3 GET 0-AI

## Recommended Actions

1. Block cook phase 5 essay-empty → 3-AI cho đến khi essay POST require deps current
2. API reject archived; write filter không trần `status`
3. Throttle theo userId + question cooldown; `@UserId()` only
4. Xóa phase-02 step 3 "tạm 404"; lock GET 0-AI bằng test
5. Sửa `hasSampleEssay` = public T1 figure-lint
6. Sửa mọi citation FAILED trước khi cook (usage log, remove-watermark, toResponse, Document, sort, throttle 6)
7. Public GET draft 404 + 0 OpenAI test bắt buộc
8. statusMutation invalidate onError
9. Empty G/C có nút generate no-force

## Metrics
- Type Coverage: n/a (plan review)
- Test Coverage: n/a
- Linting Issues: n/a
- Claims sampled: 32
- VERIFIED: 23 | FAILED: 9 | UNVERIFIED: 0

## Unresolved Questions
- User đã chọn soft publish — không đảo. Soft + badge sai (Finding 5) = spend công khai; có chấp nhận hard-warn T1 dirty legacy không?
- `force` có được phép trên published production questions, hay chỉ draft QC?
- Có chấp nhận CLI prewarm là first-generate (copy empty hiện tại) và **cấm** UI generate empty — trái Goal 1?
