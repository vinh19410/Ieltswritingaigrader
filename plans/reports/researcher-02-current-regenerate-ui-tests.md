# Researcher-02 — Current admin regenerate UX + tests

Date: 2026-08-17  
Scope: scout "Nội dung học (cache)" regenerate — đổi 1 click "Tạo theo framework hiện tại" thành pipeline 3 tab  
Docs impact: none (research only)  
Không implement. Không tạo plan dir.

**Verdict (ranked):** 1 nút section-level phía trên 3 tab, 1 confirm, client (hoặc API mới) chạy **G → C → E tuần tự**. Bỏ 3 nút in-tab. `depsReady` thành guard nội bộ, không disable UX. GET/PATCH **giữ 0 AI**. Chỉ POST spend.

---

## 1. Sources (không single-source)

| # | Source | Credibility | Dùng cho |
|---|---|---|---|
| 1 | Live UI: `admin-question-learning-surfaces.tsx`, 3 tab, `admin-question-regenerate-surface-button.tsx`, `admin-question-surface-flags.ts` | Highest — code đang chạy | Visibility, copy, placement |
| 2 | `use-admin-question-mutations.ts` + `api-client.ts` regenerate* | Highest | Mutation, invalidation, no-`force` |
| 3 | `admin-writing-questions.controller.ts` GET/PATCH/POST + `admin-question-learning-content.service.ts` | Highest | Spend contract, 409 essay deps |
| 4 | `writing-guide.service.ts` / `collocation.service.ts` / `sample-essay-framework.service.ts` | Highest | `force` skip-cache; essay **không** regen G/C khi force essay |
| 5 | Tests: `admin-question-surface-flags.test.ts`, `admin-question-learning-surfaces-tabs.test.tsx`, `admin-question-learning-content.test.ts`, `admin-writing-questions.generate.test.ts`, guard-wiring | High | Cái gì **sẽ/không** gãy |
| 6 | `plans/260815-0911-.../phase-05-web-tab-ui-regenerate-buttons-tests.md` | Medium — plan drift (status pending, success criteria tick sẵn; một dòng tự mâu thuẫn) | Intent gốc per-surface; **không** authority cho pipeline mới |

`plans/reports/researcher-02-learning-content-edit.md` **stale** (nói admin chưa có GET/PATCH). Bỏ.

---

## 2. Current UX (verified)

Section `Nội dung học (cache)` mount 3 tab `forceMount` (draft sống khi đổi tab). Mỗi tab tự GET surface. **3 nút in-tab độc lập**, cùng label `"Tạo theo framework hiện tại"`.

Parent `AdminQuestionLearningSurfaces` tạo 3 mutation riêng; `onRegenerate` = 1 POST/tab. `generateBusy` = bất kỳ mutation pending → disable generate **và** Save/Re-anchor **mọi** tab.

`RegenerateSurfaceButton` (`:28`): confirm rồi POST. Comment + `api-client` **không** gửi `?force=`. Confirm copy:

- Title theo kind: "Tạo hướng dẫn viết? / collocations? / bài mẫu?"
- Body: tốn token ~15–60s
- G/C thêm: "Bài mẫu sẽ lệch anchor (stale) — có thể cần tạo lại ở tab Bài mẫu."
- Essay: không cascade sentence

Placement trong tab:

| State | Guide / Colloc | Essay |
|---|---|---|
| Empty (GET 404) | nút dưới `EmptySurfaceAlert` | nút dưới empty (copy riêng: tạo sau khi G+C current) |
| Có cache + showGenerate | footer dưới Save | stale/current: footer dưới Save/Re-anchor; **legacy: nút cạnh banner, không editor** |
| `current` | ẩn nút | ẩn nút |

Empty copy (`admin-question-learning-surface-shared.tsx:43-48`): G/C "nút bên dưới"; essay "Tạo sau khi hướng dẫn và collocations đã current."

---

## 3. Visibility matrix — `shouldShowRegenerateButton`

Pure helper `admin-question-surface-flags.ts:30-37`. **Không** biết `status` / `depsReady`. Archived + deps nằm ở tab.

| kind | empty | current | stale | legacy |
|---|---|---|---|---|
| `writing-guide` | **SHOW** | hide | **SHOW** | hide (`legacy` không phải validity G; test assert false) |
| `collocations` | **SHOW** | hide | **SHOW** | hide |
| `sample-essay` | **SHOW** | hide | **SHOW** | **SHOW** |

G/C contract validity chỉ `current \| stale`. Essay thêm `legacy`.

### Disable (không phải hide)

| Condition | Guide | Colloc | Essay |
|---|---|---|---|
| `status === "archived"` | disabled | disabled | disabled |
| `generateBusy` (any POST pending) | disabled + pending label | same | same |
| `!depsReady` | — | — | **disabled** (vẫn **hiện** nếu empty/stale/legacy) |

`depsReady` (`admin-question-learning-sample-essay-tab.tsx:64-65`):

```ts
guideQuery.data?.validity === "current" && collocQuery.data?.validity === "current"
```

404 / loading / stale G hoặc C → `false`. **Không có tooltip/lý do disable** ngoài empty copy. API cùng invariant: `assertEssayDependenciesCurrent` → 409 `"Cần hướng dẫn và collocations current trước khi tạo bài mẫu"` (`controller.ts:63,401-413`; test `generate.test.ts:42-52`).

Nút **không** hiện khi cả 3 `current` — "tạo lại khi đã current" **không có UI**.

---

## 4. Mutation / invalidation / spend path

### Client

3 hàm `api-client.ts:812-852` — POST, **không query, không body, không `force`**:

- `POST /admin/questions/:id/generate-writing-guide`
- `POST /admin/questions/:id/generate-collocations`
- `POST /admin/questions/:id/generate-sample-essay`

GET admin surfaces: `/writing-guide` `/collocations` `/sample-essay` — comment `api-client.ts:750-752` cấm public lazy-gen.

### Hook (`use-admin-question-mutations.ts:212-246`)

Mỗi regen:

- success toast riêng (G/C: "Kiểm tra tab Bài mẫu nếu essay bị stale"; E: "Đã tạo bài mẫu theo framework hiện tại.")
- error toast
- **success + error** đều `invalidateAllSurfaces(id)`:
  - `["admin", "question-surface", id]` (cả 3 kind)
  - `["admin", "question", id]`
  - `["admin", "questions"]` list (badge G/C/E)

Không set local content từ response. `useSurfaceDraft` reset khi `generatedAt` đổi → **draft bẩn 3 tab bị wipe** sau regen.

`generateBusy` đã khóa cross-tab. Pipeline chỉ cần **1** mutation `isPending` bao trùm 3 POST.

### Server generate (chỉ POST spend)

- Archived → 409, 0 AI (`generate.test.ts:26-40`)
- Throttle `@Throttle({ limit: 2, ttl: 60000 })` **per route** (`controller.ts:61`)
- `force` chỉ khi `?force=true`. UI không gửi → `force: false`
- G: `getOrGenerateGuide` — cache fresh (version) → **no-op, 0 AI**
- C: `getOrGenerateSuggestions` — `version === COLLOCATION_PROMPT_VERSION` → no-op
- E: `generateOnDemand` — `currentEntry` (version + sourceHash) → no-op
- E `force=true` **chỉ** unset essay; `depOptions` **strip force** (`sample-essay-framework.service.ts:187-196`) → G/C không bị force. **1 POST essay ≠ pipeline 3 tab.**

Stale/empty/legacy **không cần force** để spend. Current **cần force** mới tạo lại.

Không có `POST generate-learning-content` / generate-all.

### GET/PATCH = 0 AI (confirmed, 3 lớp)

1. Controller `:146-148` "Cached learning-surface reads: parse-only… zero AI". `:245-247` PATCH "validate + stamp… zero AI".
2. `AdminQuestionLearningContentService` `:61-65`: no OpenAI, no `getOrGenerate*`. Parser symbol-import, không inject generate services.
3. Admin GET client chỉ đụng verb admin, không public.

Public GET published vẫn lazy-gen. PATCH G/C có thể `cascade.publicWillLazyRegenerate` → toast spend (user public GET essay). Pipeline POST **không** đổi GET/PATCH.

---

## 5. File inventory (plan candidates)

### Modify

| File | Why |
|---|---|
| `apps/web/src/app/components/admin-question-learning-surfaces.tsx` | Hoist 1 nút section; bỏ 3 `onRegenerate` per-kind |
| `apps/web/src/app/components/admin-question-regenerate-surface-button.tsx` | Copy 3-surface + thời gian ~45–180s; bỏ/repurpose `kind`; confirm wipe draft 3 tab |
| `apps/web/src/app/components/admin-question-learning-guide-tab.tsx` | Gỡ button + `onRegenerate` |
| `apps/web/src/app/components/admin-question-learning-collocations-tab.tsx` | same |
| `apps/web/src/app/components/admin-question-learning-sample-essay-tab.tsx` | Gỡ button; `depsReady` không disable nút (pipeline tự sequence) |
| `apps/web/src/app/components/admin-question-surface-flags.ts` | Đổi/thêm `shouldShowRegenerateAllButton` (any empty/stale/legacy) |
| `apps/web/src/app/components/admin-question-surface-flags.test.ts` | Matrix per-surface **sẽ sai** nếu đổi helper; viết lại |
| `apps/web/src/app/components/admin-question-learning-surface-shared.tsx` | Empty copy "nút bên dưới" / "tạo sau khi G+C current" lệch nếu nút lên section |
| `apps/web/src/app/hooks/use-admin-question-mutations.ts` | 1 `regenerateAllLearningContentMutation`: G→C→E; invalidate mỗi bước + cuối; toast 1 lần / partial fail |
| `apps/web/src/app/api-client.ts` | Wrapper sequential **hoặc** 1 hàm mới; `force` chỉ nếu user lock "toàn bộ kể cả current" |
| `apps/web/test/admin-question-learning-surfaces-tabs.test.tsx` | Chỉ gãy nếu bỏ `forceMount` / đổi default tab / thêm markup phá `role=tabpanel` count |
| `apps/api/src/admin/admin-writing-questions.controller.ts` | Optional: `POST :id/generate-learning-content` sequence server-side |
| `apps/api/src/admin/admin-writing-questions.generate.test.ts` | Giữ 409 essay-without-deps; thêm test pipeline order + archived |
| `apps/api/src/admin/admin-writing-questions.controller.guard-wiring.test.ts` | `HANDLER_NAMES` phải thêm handler mới nếu có endpoint mới |

### Create

| File | Why |
|---|---|
| `apps/web/src/app/components/admin-question-regenerate-surface-button.test.tsx` | Phase-05 đã list — **chưa tồn tại**. Confirm → 1 pipeline; pending chặn double-click |
| Hook/pipeline unit test (web) | Sequential 3 POST; stop khi G/C fail (không gọi E); invalidate từng bước |
| API generate-all test (nếu chọn endpoint mới) | Order G→C→E; 409 archived; 0 AI GET/PATCH regression |

### Delete

Không bắt buộc. Có thể xóa `kind` trên button nếu 1 nút. **Không xóa** 3 POST — pipeline/public/prewarm cần.

### Keep / không đụng

GET/PATCH 3 surface, contracts PATCH schemas, `AdminQuestionLearningContentService` (AI-free), list badges, publish warning, `forceMount` tabs.

---

## 6. Tests sẽ gãy nếu 1 click = 3 tab

Coverage **mỏng**. Nhiều behavior phase-05 tick nhưng **không có test**.

### Sẽ gãy (nếu đổi contract helper / gọi sai thứ tự)

| Test | File | Vì sao |
|---|---|---|
| `shouldShowRegenerateButton` "shows G/C on empty or stale, hides current" | `admin-question-surface-flags.test.ts:50-55` | Helper per-surface. Section-level "show nếu **any**" hoặc luôn hiện khi current → assert `collocations current === false` / `guide current hide` **fail** nếu reuse cùng hàm |
| `shouldShowRegenerateButton` essay current hide | `:57-62` | Cùng lý do nếu 1 nút luôn hiện |
| `rejects essay generate when guide or collocations are not current` | `admin-writing-questions.generate.test.ts:42-52` | **3 POST song song** hoặc E trước G/C → 409. Pipeline tuần tự **không** gãy test này |
| Guard `HANDLER_NAMES` | `controller.guard-wiring.test.ts:10-31` | Chỉ gãy nếu thêm handler, quên update list |

### Không gãy (không assert regenerate semantics)

| Test | Note |
|---|---|
| `admin-question-learning-surfaces-tabs.test.tsx` | 3 pane `forceMount` + hide class + default guide. SSR, không click |
| `admin-question-learning-content.test.ts` | Editor/PATCH helpers, 404→null, banners. **0** regenerate / mutation invalidate |
| Learning-content.service.test.ts | GET/PATCH parse/stamp. Pipeline không đụng |
| Collocation/guide/essay service tests | `force`/cache paths độc lập |

### Không tồn tại (plan tưởng có — không break vì không chạy)

- `RegenerateSurfaceButton` confirm → 1 `mutateAsync`
- Double-click pending
- Mutation invalidate keys
- Essay empty có nút; guide stale có nút
- Phase-05:29 "archived × mỗi state → disabled" — **không test** (`shouldShow` không nhận status)
- Phase-05:29 "essay hiện nhưng disabled khi G/C chưa current" — **không test** (`depsReady` chỉ trong tab)
- Phase-05:32 "guide empty KHÔNG" **mâu thuẫn** code + test (empty = SHOW)

**Kết luận test:** đổi 1-click-all **ít test đỏ tự động**. Rủi ro chính là **hành vi product** (cascade "regen G → essay stale → nút tab essay") và 409 nếu sequence sai. Plan phải **thêm** test pipeline; đừng tin suite hiện tại.

---

## 7. Placement — ranked

User: *"khi chọn tạo lại theoframework hiện tại thì sẽ re-generate toàn bộ cho cả 3 tab."* Đổi **nghĩa action**, không giữ per-surface generate.

### Trade-off

| Option | Match wording | Honesty (confirm) | Complexity | Token / timeout | Maintenance | Dirty-draft |
|---|---|---|---|---|---|---|
| **A. 1 nút section-level** | Cao — 1 chỗ "tạo lại" = cả bộ | Cao — 1 dialog 3 spend | Thấp UI; pipeline 1 hook | 3 POST tuần tự; copy 45–180s | 1 control; `depsReady` nội bộ | 1 warning 3 tab |
| B. Giữ 3 nút in-tab, cùng pipeline | Trung — 3 entry cùng effect | Thấp — title "Tạo hướng dẫn?" nhưng đốt C+E | Trung — 3 UI, 1 fn | Same spend, dễ double-confirm | Copy/cascade hiện tại **sai** | 3 nút wipe sibling draft, kém rõ |
| C. Hybrid (section + giữ in-tab) | Thấp — 2 semantics | Thấp | Cao | Dễ double-spend | Trái KISS | Xấu |

### Ranked choice

1. **A — 1 nút section** (chọn). Đặt cạnh `<h3>Nội dung học (cache)</h3>` (trước `TabsList`). Mọi tab thấy cùng action; `forceMount` không nhân 3 nút. Confirm: "Tạo lại hướng dẫn + collocations + bài mẫu? 3 lần AI (~45–180s). Mất edit chưa lưu cả 3 tab."
2. B — chỉ nếu muốn giữ empty-state CTA trong pane. Khi đó **đổi title** thành "Tạo lại cả 3 nội dung?" — thực chất 3 clone của A. Không recommend.
3. C — loại. YAGNI.

`depsReady` disable **không** còn trên UI: pipeline G rồi C rồi E. Essay empty copy "tạo sau khi G+C current" phải sửa (pipeline lo deps).

Visibility nút section (khuyến nghị, chờ lock force):

- Ẩn/disable archived
- Hiện nếu **bất kỳ** tab empty/stale/legacy (OR của matrix hiện tại)
- Nếu user muốn regen khi **cả 3 current** → hiện luôn (trừ archived) + bắt buộc `force=true`

---

## 8. Pipeline shape (architectural fit)

Stack hiện tại: Vite/React + TanStack Query + 3 POST đã ship + prewarm local đã G→C→E (`README` learning-content prewarm).

| Approach | Perf | Complexity | Cost | Adoption | Fit |
|---|---|---|---|---|---|
| **1. Client sequential 3 POST, no new API** | 3 RTT; pending dài; throttle 2/60s **per route** → 1+1+1 OK | Thấp | 3 spend nếu force/stale | Thấp — reuse | **Best KISS** |
| 2. New `POST generate-learning-content` | 1 RTT; proxy 504 cả chuỗi 45–180s | Trung API | Same | Thêm contract/throttle/guard test | Tốt nếu muốn 1 audit verb |
| 3. Chỉ POST essay, tin `generateOnDemand` deps | **Sai** — deps **không** force G/C; controller **409** nếu G/C chưa current | Giả-thấp | Không regen C current | Cao — trái guard vừa ship | **Cấm** |

**Chọn 1.** Option 2 follow-up nếu timeout/ops muốn 1 verb.

Thứ tự bắt buộc: **G → C → E**. C fail → **không** gọi E (essay stale, đúng). G fail → stop. Invalidate sau mỗi bước (tab refetch). Partial toast rõ.

### `force` (phải hỏi — đụng quyết định cũ)

Code lock: "UI never sends `force`" (`regenerate-surface-button.tsx:28`).

| Policy | "Toàn bộ 3 tab" | Spend khi C đã current | Risk |
|---|---|---|---|
| **P1. Force từng surface đã current; empty/stale/legacy no-force** | Đúng nghĩa regenerate | C current vẫn đốt | Đảo "never force" có chủ đích |
| P2. Always `force=true` cả 3 | Đơn giản | Empty cũng force (tương đương generate) | Same + noisy |
| P3. Never force (giữ) | **Sai** nếu 1 tab current — no-op | C giữ nguyên khi G mới | Essay vẫn regen vì hash đổi; **không** "toàn bộ" |

Wording user = P1 hoặc P2. **Không tự đảo P3.** Plan phải hỏi.

---

## 9. Adoption risk

| Item | Note |
|---|---|
| Maturity | 3 POST + UI per-surface **mới** (2026-08-17). Pipeline = đổi product, không API mới (nếu chọn client-seq) |
| Community | N/A (internal admin) |
| Breaking | Phase-05 success "regen G → essay stale → nút tab E" **chết**. Confirm cascade copy chết |
| Abandon | 3 POST vẫn cần public/prewarm |
| Timeout | 3× 15–60s; copy hiện tại **nói dối** nếu pipeline. Dialog đóng ngay `void onConfirm()` — pending phải cover cả chuỗi |
| Throttle | Retry giữa chừng: còn 1 slot/route/phút |
| Partial spend | G OK + C fail = tiền G, E không chạy, essay stale |
| Dirty draft | `forceMount` + restamp wipe 3 editor — confirm phải nói |

---

## 10. GET/PATCH 0 AI — lock cho plan

- Admin GET 3 surface: parse-only, 404 nếu absent/unparseable, 200 + `validity` nếu parse được (kể cả stale).
- Admin PATCH 3 surface: validate + server stamp. Không `getOrGenerate`.
- Public GET published: **vẫn** lazy AI — admin UI **không** gọi.
- Chỉ `POST generate-*` (và public miss) spend.
- Pipeline mới: thêm POST hoặc gọi lại 3 POST. **Không** nhét generate vào GET/PATCH.

---

## 11. Limitations

- Không chạy test suite; đọc source + test files.
- Không đo latency/token thật 3 POST.
- Không audit proxy timeout Render/VPS cho 180s.
- Không đọc hết `admin-question-learning-content.service.test.ts` (GET/PATCH only — ngoài UX regenerate).
- Phase-05 / archive 260817 = intent cũ per-surface; code đã ship lệch plan (G/C empty **có** nút; `shouldShow` tách file riêng).

---

## Unresolved questions

1. **Force policy:** P1 (force current only) / P2 (always force) / P3 (never)? User "toàn bộ" vs lock "UI never sends force".
2. Nút section khi **cả 3 current**: ẩn (giống nay) hay hiện (force regen)?
3. Client sequential (khuyến nghị) vs `POST generate-learning-content`?
4. Fail giữa pipeline: stop + toast remaining, hay retry C/E?
5. Published + pipeline: có extra confirm (3 spend + public cache đổi) ngoài dialog hiện tại?

Status: DONE
Summary: UX hiện 3 nút in-tab độc lập, visibility empty/stale/(essay legacy), essay disable khi !depsReady; 1 click all-3 nên là 1 nút section + G→C→E, không dựa essay POST. GET/PATCH vẫn 0 AI; test tự động gần như không cover regenerate nên plan phải viết test mới.
Concerns/Blockers: Phải lock force policy trước implement — "toàn bộ 3 tab" xung đột "UI never sends force".
