# Tester: issue #220 linked 3-tab regenerate

Date: 2026-08-17  
Worktree: `Ieltswritingaigrader-220-admin-linked-3-tab-regenerate`  
Branch: `feat/220-admin-linked-3-tab-regenerate`  
Plan: `plans/260817-1846-admin-linked-3-tab-regenerate-learning-content/`  
Mode: Diff-aware mapping + **đúng 3 lệnh user giao**. Không `vite build`. Không start Vite/port 9000. Không sửa implementation.

Contracts `packages/contracts/dist` đã có → không rebuild.

## Diff-aware mode: analyzed 20 changed files

Working tree (unstaged + untracked) vs `HEAD`:

**Changed (impl/tests):**
- `apps/web/src/app/api-client.ts` — `?force=true` helper
- `apps/web/src/app/hooks/run-admin-question-regenerate-all-learning-content.ts` (new)
- `apps/web/src/app/hooks/use-admin-question-regenerate-all-learning-content.ts` (new)
- `apps/web/src/app/hooks/use-admin-question-mutations.ts` — xóa 3 regen mutation
- `apps/web/src/app/components/admin-question-learning-surfaces.tsx`
- `apps/web/src/app/components/admin-question-regenerate-linked-learning-content-button.tsx` (new)
- `apps/web/src/app/components/admin-question-regenerate-surface-button.tsx` (deleted)
- 3 tab + `admin-question-learning-surface-shared.tsx` — bỏ nút in-tab, `generateBusy` save
- `apps/web/src/app/components/admin-question-surface-flags.ts` + `.test.ts`
- `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx`
- `apps/web/test/admin-question-regenerate-linked-learning-content-button.test.tsx` (new)
- `apps/web/test/use-admin-question-regenerate-all-learning-content.test.ts` (new; test **runner**, không test hook React)

**Changed (docs/plans, no tests):** `docs/system-architecture.md`, plan 260817-1846 (4 file), 3 redteam report untracked.

**Mapped (Strategy A/C) — lý do chọn:**

| Changed | Mapped test | Strategy |
|---------|-------------|----------|
| `run-admin-question-regenerate-all-learning-content.ts` | `apps/web/test/use-admin-question-regenerate-all-learning-content.test.ts` | A (co-located via glob `test/*`) |
| `admin-question-regenerate-linked-learning-content-button.tsx` | `apps/web/test/admin-question-regenerate-linked-learning-content-button.test.tsx` | A |
| `admin-question-learning-surfaces.tsx` + delete in-tab button | `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx` | A/C |
| `admin-question-surface-flags.ts` | `src/app/components/admin-question-surface-flags.test.ts` | A (glob `src/app/components/*.test.ts`) |
| API lock #7 essay POST lẻ 409 | `apps/api/src/admin/admin-writing-questions.generate.test.ts` | C (user lệnh; giữ 409) |

User yêu cầu **full web suite** + 1 file API → không escalate workspace-wide. Config/package.json không đổi. Không auto-escalate `--full` monorepo.

**Unmapped:**

- [!] `apps/web/src/app/api-client.ts` (`adminGenerateQuery` + 3 `regenerateAdminQuestion*`) — không test. Runner mock deps; **không** chứng minh URL có `?force=true`.
- [!] `apps/web/src/app/hooks/use-admin-question-regenerate-all-learning-content.ts` — file test cùng tên chỉ import runner. Hook toast / `onError` published-abort / `mutateAsync` wiring **0 execute**.
- [!] 3 tab (`*-guide/collocations/sample-essay-tab.tsx`) — `generateBusy` disable Save không assert.
- [!] `admin-question-learning-surface-shared.tsx` — copy empty-state trỏ nút section, không test.
- [!] `use-admin-question-mutations.ts` — xóa 3 mutation; typecheck bắt leftover import, không có test hành vi.
- Docs/plans: không cần test.

## Test Results Overview

| Command | Exit | Tests | Pass | Fail | Skip | Duration |
|---------|------|-------|------|------|------|----------|
| `pnpm --filter @writebuddy/web typecheck` | **0** | — | tsc sạch | 0 | — | `tsc --noEmit` |
| `pnpm --filter @writebuddy/web test` | **0** | 200 | **200** | 0 | 0 | 2232ms |
| `pnpm --filter @writebuddy/api exec node --import tsx --test src/admin/admin-writing-questions.generate.test.ts` | **0** | 2 | **2** | 0 | 0 | 1700ms |

```
Diff-aware mode: analyzed 20 changed files
  Changed: web client/hooks/tabs/flags + tests + docs/plans
  Mapped: 4 web test files (A/C) + 1 API generate test (C)
  Unmapped: api-client force query, React hook wrapper, 3 tab generateBusy, shared empty copy, mutations delete
Ran 200/200 web + 2/2 API generate (user-specified): 202 passed, 0 failed
```

Không flaky trên 1 run suite + 1 run coverage subset (14/14). Không skip/todo.

Issue-220 subset (trong web suite):

| Suite | Tests | Pass |
|-------|-------|------|
| `runRegenerateAllLearningContent` | 5 | 5 |
| `RegenerateLinkedLearningContentButton` | 2 | 2 |
| `AdminQuestionLearningSurfaces tabs` (thêm 1 case linked button) | 4 | 4 |
| `shouldShowLinkedRegenerateButton` | 1 | 1 |
| API generate guards | 2 | 2 |

## Coverage Metrics

`--experimental-test-coverage` trên 4 file test mapped (14 tests). Không có coverage gate 80% trên `@writebuddy/web`.

| File | Line | Branch | Func | Uncovered / ý nghĩa |
|------|------|--------|------|---------------------|
| `admin-question-surface-flags.ts` | 100% | 100% | 100% | none |
| `run-admin-question-regenerate-all-learning-content.ts` | 95.71% | 92.31% | 66.67% | `peekFailedStep` / `stepNumber` không assert ở runner; report cũng flag 12–14 |
| `admin-question-learning-surfaces.tsx` | 98.81% | 100% | 66.67% | `onConfirm` → `mutateAsync` không fire (SSR markup) |
| `admin-question-regenerate-linked-learning-content-button.tsx` | 98.70% | 85.71% | 50% | line 61 `void onConfirm()` — confirm click **không** chạy |
| `use-admin-question-regenerate-all-learning-content.ts` | 76.62% | 75% | 28.57% | 38, 44–48, 51–53, 56–64: mutationFn, toast step/success/error, published abort |
| `api-client.ts` (include rộng) | 38.23% | 57.14% | 3.80% | `adminGenerateQuery` + 3 POST regen **không hit** |

All-files subset (6 include): line 51.66% — kéo xuống vì `api-client.ts` khổng lồ.

## Plan AC vs test evidence

| AC | Result | Evidence |
|----|--------|----------|
| 1 confirm → 3 POST `?force=true` G→C→E | **PARTIAL** | Runner: 3 call `force: true` đúng thứ tự. **Không** HTTP/`authFetch`/`?force=true` trên URL. Confirm click không execute. |
| 3×200 → `validity: current` + essay `sourceHash` = digest(G)+digest(C) | **UNTESTED** | Cần live/API. Unit mock `{ id }`. |
| G hoặc C fail → E không gọi | **PASS** | 2 runner cases |
| Retry không POST lại bước đã 200 | **PASS** | retry từ C sau C fail |
| `failedStep` không leak q1→q2 | **PASS** | isolation case |
| 3×`current` vẫn thấy nút | **PASS** | flag luôn `true`; tabs SSR 1 label section |
| archived disabled | **PARTIAL** | Button SSR `disabled` khi `archived`. Surfaces tabs chỉ mount `status="draft"`. API archived generate 409 vẫn xanh. |
| 1 chain không 429 | **UNTESTED** | ngoài unit |
| GET/PATCH 0 AI; không endpoint mới | **NOT RE-RUN** | generate.test.ts chỉ 409 essay lẻ + archived. Không grep/handler-count trong session này. |
| 0 nút in-tab | **PASS** | tabs test: 1× "Tạo lại…", 0× "Tạo theo framework hiện tại" |
| Confirm copy 3 surface + wipe | **PASS** | export string match. Dialog published warning = constant only (SSR dialog đóng). |
| Typecheck + web tests xanh | **PASS** | 3 lệnh exit 0 |
| 260815 `:25-26` superseded | **DOCS** | verified `plan.md:25` có chữ "superseded" — không phải test |

## Failed Tests

None.

## Error / edge coverage

**Covered:** G fail stop; C fail stop + invalidate; resume từ fail; isolation questionId; archived button disabled; pending label `bước 2/3`; API archived 409; essay generate khi guide missing → 409.

**Missing (rủi ro thật):**

1. **`?force=true` URL** — regression nếu `adminGenerateQuery` quên gắn / typo `force=1`. Runner vẫn xanh.
2. **Confirm trước mutate** — Phase 3 yêu cầu. SSR không mở AlertDialog; `onConfirm` line 61 uncovered. Double-click/pending trên Action trong dialog không test.
3. **Hook React Query** — toast step, success, error label, `PUBLISHED_ABORT_AFTER_GUIDE` khi fail C/E trên published: 0 test.
4. **E fail + resume từ E** — chỉ G/C fail.
5. **`generateBusy` chặn Save 3 tab** — wiring có (`disabled={… \|\| generateBusy}`), không assert.
6. **Surfaces archived** — parent truyền `archived={status==="archived"}` không render với archived.
7. **sourceHash / validity sau 3×200** — AC sản phẩm; unit không chứng minh.
8. Timeout Caddy/CF, 429, abort unmount — lock YAGNI / ngoài lệnh.

## Performance Metrics

- Web suite: 2.23s. Slowest pre-existing: `HighlightedRewrite` ~132ms; `GradingParagraphFeedbackSection` ~82ms; surfaces tabs ~55ms.
- Issue-220 tests: runner ~2.5ms, button ~8ms, tabs ~55ms.
- API generate: 1.70s (tsx boot + Nest import), 2 case <1ms mỗi cái.
- Không leak/resource. Không slow-test mới.

## Build Status

- Typecheck `@writebuddy/web`: **success**, 0 warning stdout.
- Không `vite build` / không `pnpm --filter @writebuddy/api typecheck` (ngoài 3 lệnh).
- Contracts dist sẵn, không rebuild.

## Critical Issues

None blocking 3 lệnh user. Acceptance "cả 3 exit 0" **đạt**.

## Recommendations

1. **P1 test:** mock `authFetch`/`fetch` assert 3 URL `.../generate-writing-guide|collocations|sample-essay?force=true` theo thứ tự. Đây là lỗ hổng lớn nhất — AC `?force=true` hiện chỉ là `options.force` trên mock.
2. **P1 test:** hook hoặc surfaces — `mutateAsync` chỉ sau confirm; published + fail C → toast warning; E không gọi.
3. **P2:** E fail resume; surfaces `status="archived"` button disabled; Save disabled khi `generateBusy` (source-read hoặc RTL).
4. **P2:** `peekFailedStep` / `stepNumber` assert trực tiếp (hook dùng; runner không đụng).
5. Không cần full API suite trừ khi merge đụng controller/service. `generate.test.ts` đủ lock 409 essay lẻ.
6. AC `sourceHash`/`validity` = smoke tay / integration, không giả bằng mock.

## Next Steps

1. 3 lệnh xanh → test gate user giao **pass**. Có thể ship về mặt lệnh.
2. Trước merge: cân nhắc P1 URL `?force=true` — 1 test ngắn, chặn regress im lặng.
3. Smoke tay (phase-03): draft empty 3×force; published 3×current reroll; abort C → E không đổi.

## Unresolved questions

- Live Caddy/CF timeout 45–180s đã đo chưa? Unit không cover.
- `sourceHash` sau 3×200 đã smoke trên dev chưa?
- Có test GET/PATCH 0 AI riêng cần re-run ngoài 3 lệnh này không? Session này không chạy.

Status: DONE_WITH_CONCERNS  
Summary: 3/3 lệnh exit 0 — web typecheck sạch, 200/200 web pass, 2/2 API generate pass. AC pipeline G→C→E + stop/resume + 1 nút section xanh ở unit; `?force=true` trên HTTP, confirm-click, hook toast, sourceHash live vẫn lỗ.  
Concerns/Blockers: không block lệnh giao. Concern: `adminGenerateQuery` + hook wrapper + confirm `onConfirm` chưa execute — regress force/confirm có thể lọt.
