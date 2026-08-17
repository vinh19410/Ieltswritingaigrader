# Code Review — issue #220 admin linked G→C→E regenerate

Date: 2026-08-17  
Reviewer: staff / production-readiness  
Worktree: `Ieltswritingaigrader-220-admin-linked-3-tab-regenerate`  
Branch: `feat/220-admin-linked-3-tab-regenerate`  
Diff: **working tree uncommitted** (HEAD vẫn `1b04415d` plan-only). Review `git diff` + 5 file untracked, không `origin/main...HEAD` (nhánh chứa cả #196/#216).  
Plan: `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/`  
Skills: `ak-scout` edge-case + `ak-code-review` spec → quality → checklist two-pass.

**Score: 7/10**

AC hành vi + lock 8 quyết định khớp code. Typecheck/test xanh. Lỗ production: pipeline 45–180s không có in-flight mutex — unmount/đổi đề rồi bấm lại phá invariant G↔C↔E (đúng lý do issue tồn tại). Không Critical auth/XSS/contract. Không đảo lock.

---

## Code Review Summary

### Scope
- Files (impl): 12 tracked web/docs + 5 untracked (hook runner, hook RQ, linked button, 2 test) + 1 deleted (`admin-question-regenerate-surface-button.tsx`)
- LOC: tracked web+docs `+61/−252`; untracked 400 dòng; net ~+280 sau xóa 75 dòng per-tab button
- Focus: recent working-tree #220 only
- Scout findings: xem mục Scout bên dưới

### Overall Assessment
Web-only, đúng lock: 3 POST sẵn + `?force=true`, G→C→E stop/resume, 1 nút section, parent owns mutation, `failedStep` keyed `questionId`, GET/PATCH/API không đụng. Pattern khớp factory-hook + AlertDialog + invalidate prefix. Red-team #2 (factory 6 instance) vá **cùng mount**; sót remount/in-flight — cửa sổ 3× dài hơn per-tab cũ.

### Mandatory checks

| # | Check | Verdict |
|---|--------|---------|
| (a) | Mọi AC | **PASS** hành vi code. Test chứng minh pipeline mock + UI SSR; **không** chứng minh URL `?force=true` hay confirm-click. |
| (b) | Không regress blast-radius | **PASS** API/GET/PATCH/generateOnDemand deps. **WARN** xóa 3 mutation + 3 nút in-tab (lock #3, chủ đích). |
| (c) | Public contracts | **PASS** không schema/API/env mới. `regenerateAdminQuestion*` thêm arg optional `{ force?: boolean }` default false — tương thích. Hook `useAdminQuestionMutations` **bỏ 3 export regen** — nội bộ; grep 0 caller sót. |
| (d) | Pattern scout | **PASS** `authFetch` + RQ mutation + invalidate `question-surface`/`question`/`questions`. Runner tách khỏi hook 265 dòng. Test dưới `apps/web/test/` đúng glob. |
| (e) | lint/type/build | **PASS** `pnpm --filter @writebuddy/web typecheck` exit 0. Web suite 200/200. API generate 2/2. Không script lint riêng `@writebuddy/web`. |

### Spec compliance (Stage 1)

| # | Requirement | Status | Evidence |
|---|-------------|--------|----------|
| 1 | 1 confirm → 3 POST `?force=true` G→C→E | PASS | runner luôn `{ force: true }`; `adminGenerateQuery` gắn `?force=true`; button `void onConfirm()` sau AlertDialog |
| 2 | Mid-fail không gọi bước sau | PASS | `run-admin-question-regenerate-all-learning-content.ts:55-65` + test G/C fail |
| 3 | Retry skip bước 200 | PASS | Map `failedStepByQuestionId` + test retry từ C |
| 4 | 3×current vẫn hiện nút | PASS | button luôn render; `shouldShowLinkedRegenerateButton` ≡ true |
| 5 | archived disabled | PASS | `disabled={archived \|\| pending}` |
| 6 | GET/PATCH 0 AI; không endpoint mới | PASS | API không trong diff; learning-content service vẫn cấm `getOrGenerate*`; controller vẫn 3 POST cũ |
| 7 | generateOnDemand deps unforced | PASS | `sample-essay-framework.service.ts:187-192` strip `force` — không đổi |
| 8 | Essay POST lẻ 409 deps | PASS | `assertEssayDependenciesCurrent` + generate.test.ts 2/2 |
| 9 | Parent owns mutation; failedStep keyed id | PASS | surfaces gọi hook; button props-only; Map theo `questionId` |
| 10 | Tests dưới `apps/web/test/` | PASS | 2 file mới + tabs test; flags test vẫn `components/*.test.ts` (glob hợp lệ) |
| 11 | 260815 superseded, không rewrite | PASS | `plan.md:25` đã có chữ superseded |
| 12 | Docs 1 câu architecture | PASS | `docs/system-architecture.md:215` |
| 13 | Empty copy không "nút bên dưới" / "tạo sau khi G+C" | PASS | `SURFACE_EMPTY_MESSAGE` / `ESSAY_EMPTY_MESSAGE` trỏ nút section |
| 14 | generateBusy khóa Save/Re-anchor | PASS | 3 tab `disabled={… \|\| generateBusy}` — **0 test** |
| 15 | Toast bước / partial / published abort sau G | PASS code | hook `onStep`/`onError`; **0 test** |

Stage 1: **PASS** (thiếu test, đủ hành vi). Stage 2 chạy.

---

### Critical Issues

Không. Không lỗ authz, XSS, IDOR, secret, breaking schema/API/env.

---

### High Priority

**H1. Pipeline không mutex — remount/đổi đề bấm lại phá invariant G↔C↔E**

- **Where:** `run-admin-question-regenerate-all-learning-content.ts:9-69`; `use-admin-question-regenerate-all-learning-content.ts:31-70`; `admin-question-edit-page.tsx:129-133` (không `key={questionId}`)
- **Problem:** `failedStepByQuestionId` module-level nhưng **không** `inFlight`. `useMutation` instance-local; `isPending` chết khi unmount. `query-client.ts` mutation `retry: false` — không phải thủ phạm.
  - `q1` đang chạy → `question` query đổi key → `{question ? surfaces : null}` unmount hook. mutationFn **vẫn chạy**. Quay lại `q1` (hoặc cache miss) → hook mới, `isPending=false` → confirm thứ 2 = pipeline song song. Interleave force G₂ trong lúc C₁ persist → C neo G cũ, E hash lệch. Đúng failure mode issue #220 muốn chặn. Cửa sổ 45–180s, admin sang list/đề khác rồi bấm lại vì tưởng request chết — thực tế.
  - `q2` **còn cache** (`staleTime` 30s): surfaces **không** unmount → `isPending` của `q1` khóa Save/`Đang tạo 3 nội dung` trên **q2**. `onSuccess` toast "Đã tạo lại 3 nội dung" không ghi id → admin tưởng q2 đã reroll.
- **Không đảo lock:** red-team #5 reject AbortSignal/persist; lock #2 chỉ cấm retry force bước 200. Mutex in-memory không đụng lock.
- **Fix (không mega-endpoint):**
  1. Hook nhận `questionId`. `mutationKey: ['admin','regenerate-all-learning', questionId]`. Pending = `useIsMutating({ mutationKey }) > 0` (sống sau remount).
  2. Runner: `if (inFlight.has(id)) throw`; `try/finally` delete. Cùng `questionId` không 2 chain.
  3. `AdminQuestionLearningSurfaces key={questionId}` để state nút không dính đề cũ.
  4. Toast success/error kèm `questionId` (hoặc title).
- **Test:** 2 lần `runRegenerateAllLearningContent('q1')` chồng — lần 2 throw, `calls` không double G.

Red-team #2 vá factory cùng trang; H1 là cùng class sót sau unmount.

---

### Medium Priority

**M1. `?force=true` trên HTTP không có test**

- **Where:** `api-client.ts:812-858`; hook test chỉ mock deps
- **Impact:** quên `adminGenerateQuery` / typo `force=1` → POST no-force = cache hit khi 3×current = **no-op im lặng**. Runner vẫn xanh (`options.force === true` ≠ URL). Tester cùng ngày cũng flag.
- **Fix:** 1 test mock `authFetch` — 3 URL `generate-writing-guide|collocations|sample-essay?force=true` đúng thứ tự. Default không option → URL **không** `force`.

**M2. `void onConfirm()` → unhandledrejection**

- **Where:** `admin-question-regenerate-linked-learning-content-button.tsx:65-68`
- **Impact:** `mutateAsync` reject sau `onError` toast vẫn reject. Sentry/`unhandledrejection`. Pattern cũ per-tab; chuỗi 3 bước fail nhiều hơn.
- **Fix:** `void onConfirm().catch(() => undefined)`.

**M3. Confirm copy luôn nói "3 lần AI" kể cả resume 1–2 bước**

- **Where:** `LINKED_REGENERATE_CONFIRM_BODY`; runner skip index `< startIndex`
- **Impact:** retry sau C fail chỉ gọi C+E; admin tưởng reroll G. Không phá lock #2.
- **Fix:** nếu `startStepFor(id) !== 'writing-guide'` đổi copy "tiếp từ collocations/bài mẫu; không tạo lại bước đã xong".

**M4. Metadata form không `generateBusy` — cửa sổ 45–180s**

- **Where:** `admin-question-edit-page.tsx:113-125` vs surfaces `generateBusy`
- **Impact:** đổi `prompt|task|type|imageUrl` giữa chuỗi → E CAS "Question source changed"; retry E có thể 409 deps (G/C stale vs prompt mới). Per-tab cũ cùng lỗ, cửa sổ ngắn hơn.
- **Fix:** disable form submit khi `generateBusy`, hoặc truyền pending lên page. Không bắt buộc nếu chấp nhận side effect.

**M5. Test UI phần lớn SSR/phantom**

- Button: không click confirm (line `void onConfirm` uncovered — tester coverage).
- Surfaces archived không mount `status="archived"`.
- Hook RQ (toast bước / published abort / `mutateAsync`) 0 execute.
- `generateBusy` khóa Save 0 assert.
- `shouldShowLinkedRegenerateButton` luôn `true` — không chứng minh UI.

Không weakening GET/PATCH. Không block nếu H1+M1 vá.

---

### Low Priority

- `shouldShowLinkedRegenerateButton` dead ở UI (surfaces không gọi). Phase 2 đòi helper; implementation inline "luôn hiện". Xóa helper hoặc dùng thật.
- `AdminQuestionLearningSampleEssayTab` `status: _status` leftover sau gỡ nút in-tab.
- Stale banner G/C vẫn "Chỉnh sửa rồi Lưu để restamp" — phase 2 cho phép; remedy chính là nút section, copy chưa nói.
- Plan `phase-0{1,2,3}.md` + `plan.md` `status: pending` dù code xong — lead cập nhật, reviewer không sửa.

---

### Edge Cases Found by Scout

Changed (working tree): `api-client.ts` (3 regen + `adminGenerateQuery`), `use-admin-question-mutations.ts` (xóa 3 regen + `invalidateAllSurfaces`), 3 tab + shared copy + flags, surfaces, xóa per-tab button, 3 file mới + 2 test, `system-architecture.md` 1 câu.

Dependents / blast:
- `AdminQuestionEditPage` mount surfaces — không lock metadata, không `key`.
- `generateOnDemand` deps **không** nhận `force` (`sample-essay-framework.service.ts:187-192`) — lock #7 giữ.
- Public GET lazy-gen không đổi. Published abort sau G: C cũ + G mới → visitor lazy essay lệch — toast `PUBLISHED_ABORT_AFTER_GUIDE` đúng lock #5.
- `assertEssayDependenciesCurrent` + archived 409 giữ. `HANDLER_NAMES` không thêm.
- Callers `regenerateAdminQuestion*`: **chỉ** hook linked. Default `force` false = caller tương lai không vô tình force.
- `useSurfaceDraft` reset theo `generatedAt` — wipe sau mỗi hop 200; confirm đã nói.
- Throttle 3 handler / 3 bucket — 1 chain không 429 (API không đổi; unit không cover).
- Concurrent `failedStep` Map: 2 run cùng id đọc `start=G`, cả hai force G, winner `resetFailedStep` xóa fail của loser.

Verified không lỗi:
- GET/PATCH learning-content 0 AI (comment + không generate).
- Không endpoint mới (controller 3 POST cũ).
- Mutation global `retry: false`.
- Isolation `q1`/`q2` trên Map — test có.
- Empty copy không "nút bên dưới".

Needs review (còn lại): H1 in-flight; M1 URL force; confirm-click; live sourceHash 3×200 (AC sản phẩm, unit mock `{ id }`).

---

### Positive Observations

- Lock 1–8 không bị đảo (không mega-POST, không force deps E, không GET/PATCH AI).
- Resume keyed `questionId` + test không leak q1→q2 — đúng red-team #2.
- Parent owns `mutateAsync`/`isPending` — tab không tạo factory mutation riêng; Save khóa cùng `generateBusy`.
- Xóa 3 nút + 3 mutation + helper hide-on-current — hết đường UI no-force per-tab.

---

### Side effects (explicit)

1. **Không còn generate 1 surface.** Empty 1 tab / chỉ thiếu essay → force cả 3. Lock #3. Tốn token hơn first-gen essay lẻ.
2. **`useAdminQuestionMutations` mất 3 regen export.** Grep sạch. Docs/caller tương lai phải dùng hook linked.
3. **Client `regenerate*` signature** thêm options optional — không breaking nếu gọi 1 arg.
4. **Cửa sổ AI 45–180s** (3 hop) vs 15–60s per-tab — race metadata + remount rộng hơn.
5. **`invalidateAllSurfaces` mỗi hop** = 3 đợt refetch 3 surface + detail + list. Admin-only, chấp nhận.
6. **Docs** `system-architecture.md` 1 câu. Không changelog (plan: minor).
7. **Working tree chưa commit.** `origin/main...HEAD` không phải diff #220.

Không đổi: env, contracts package, throttle, public lazy-gen, essay 409 lẻ, archived 409.

---

### Pre-Landing Review: 6 issues (0 checklist-critical security, 1 race, 5 informational)

Checklist `base.md` + `web-app.md`. Auth/XSS/CSRF/injection: không tìm thấy (không endpoint mới; copy tĩnh; `authFetch` cũ).

**Race (checklist Pass 1 — treat as blocking for ship):**
- [`run-admin-question-regenerate-all-learning-content.ts:9`] Map + async không in-flight. Fix: H1.

**Issues (non-blocking):**
- [`api-client.ts:812`] `adminGenerateQuery` 0 test URL
- [`admin-question-regenerate-linked-learning-content-button.tsx:67`] `void onConfirm()` unhandledrejection
- [`admin-question-regenerate-linked-learning-content-button.tsx:16`] copy "3 lần AI" sai trên resume
- [`admin-question-edit-page.tsx:113`] metadata save không khóa khi chain chạy
- [`admin-question-surface-flags.ts:29`] helper luôn `true`, UI không gọi

Suppressions tôn trọng: không flag style; không đòi comment threshold; không "consider X instead of Y" khi sequential 3 POST là lock.

---

### Recommended Actions

1. **Trước merge:** H1 in-flight + `mutationKey`/`useIsMutating` + `key={questionId}` + test double-start. Không ship invariant-break.
2. **Trước merge hoặc ngay sau:** M1 test `authFetch` URL `?force=true` (chặn no-op current).
3. M2 `.catch` trên confirm.
4. M3 copy resume (optional, UX).
5. M4 khóa metadata save — cân nhắc, cửa sổ dài.
6. Lead: đánh dấu phase 1–3 complete **sau** H1; đừng tick chỉ vì typecheck xanh.
7. Smoke tay (phase-03, chưa thấy evidence session này): draft empty 3×force; published 3×current reroll; abort C → E không đổi; **đổi đề giữa chừng rồi bấm lại**.

### Metrics
- Type Coverage: web `tsc --noEmit` sạch (strict base `false`; `strictNullChecks` web on). Không % instrumentation.
- Test Coverage: web suite **200/200**. Issue-220 subset 5 runner + 2 button + 1 tabs + 1 flags + 2 API generate = xanh. Hook wrapper / `adminGenerateQuery` / confirm click / generateBusy Save: thấp (tester: hook ~76% line, `api-client` regen 0 hit).
- Linting Issues: 0 chạy (không eslint script web). Typecheck 0.

### Plan task status (không sửa plan)

| Phase | File status | Implementation | Recommend |
|-------|-------------|----------------|-----------|
| 1 Client force + mutation | `pending` | Có runner+hook+test | Complete sau H1+M1 |
| 2 UI section button | `pending` | Có; leftover `_status`/dead helper | Complete |
| 3 Tests + 260815 + docs | `pending` | Docs+superseded+tests mỏng | Complete sau M1; AC sourceHash = smoke tay |

### Verification (fresh this session)

```
pnpm --filter @writebuddy/web typecheck          → exit 0
pnpm --filter @writebuddy/web test               → 200 pass / 0 fail (1994ms)
pnpm --filter @writebuddy/api exec node --import tsx --test \
  src/admin/admin-writing-questions.generate.test.ts → 2 pass
```

### Unresolved Questions

- Live Caddy/CF timeout 45–180s 3 hop tuần tự đã đo chưa? Unit không cover. Plan ghi A không phụ thuộc 100s.
- Smoke `sourceHash === digest(G mới)+digest(C mới)` sau 3×200 đã chạy trên dev chưa?
- H1: vá mutex trước merge, hay chấp nhận admin-only race? Reviewer: **vá**. Không hỏi đảo lock.

---

Status: DONE_WITH_CONCERNS  
Summary: #220 khớp 8 lock và AC trên code; typecheck + 200 web + 2 API generate xanh. Không Critical security/contract. High: không in-flight mutex — remount/đổi đề trong 45–180s có thể 2 chain song song, phá G↔C↔E.  
Concerns/Blockers: H1 nên chặn merge. M1 test URL `?force=true` nên có trước merge để AC "3 POST ?force=true" không chỉ sống trên mock.
