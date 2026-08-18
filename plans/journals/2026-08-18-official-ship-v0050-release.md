---
title: Official ship v0.0.50 release
date: 2026-08-18
summary: "Promote develop -> main v0.0.50: 3 beta da merge (#227/#229/#230). Tree sach, ort merge origin/main (#224), khong bump them. 1388/1388 FULL cache replay + typecheck 5/5, review 0/0. Plan finalize skip leftover 260815-1443-5. Ops: force c2 + map/chart/process, canary, no fleet prewarm."
---

# Official ship v0.0.50 release

# Ship chính thức: develop → main — v0.0.50

**Date**: 2026-08-18 17:10
**Severity**: Medium
**Component**: release promotion (develop → main), writing-guide language gate, Task 1 visual inventory, Task 2 sample templates
**Status**: Resolved

---

## What Happened

Ship chính thức develop → main, **promote 3 beta đã merge sẵn** — session này **không land feature mới**:

- **#225 / PR #227** — writing-guide EN leak: `checkGuideTeacherLanguage` trên generate/PATCH only; freshness/parse không check. Không bump `GUIDE_SCHEMA_VERSION`. Student chrome VI.
- **#228 / PR #229** — Task 1 visual inventory: luna một lần; Flash G/C/E text-only; official DeepSeek text-only; image invalid fail-closed; HIT cần `visualContentHash === inventory.imageContentHash`; public GET không `$unset` sibling.
- **#226 / PR #230** — Task 2 sample templates + cohesion. `IELTS_WRITING_FRAMEWORK_VERSION = 2026-08-18-v1` lazy miss. Không fleet prewarm.

Diễn biến session:

1. Working tree **sạch** (product). HEAD develop `4187883` sau ort merge `origin/main` (`bf0293e` / PR #224). Local `develop` ahead 2 vs `origin/develop`.
2. **Không bump version thêm**: develop đã `0.0.50`, main `0.0.48`. `@writebuddy/api` / `@writebuddy/web` vẫn `0.0.41` (pattern monorepo cũ).
3. Gate: `CI=true TURBO_UI=stream pnpm test` **1388/1388** (contracts 120, web 202, api 1066). Typecheck **5/5**. E2E không chạy.
4. Turbo test = **FULL cache replay** (4/4 cached, hash khớp, replay path từ worktree `#226`). Không `--force`.
5. Review combined landing: **0 critical / 0 informational**.
6. `ak plan resolve` best-match leftover `Ieltswritingaigrader/260815-1443-5` (sample-essay lazy gen, **pending**) — **không phải cửa sổ này**. Plan finalize **skip**. Window: #226 và #228 `completed`; #225 **giữ in-progress** (phase 3 force-regen c2 sau API live).
7. Không có `CHANGELOG.md`. Changelog dự án là `docs/project-changelog.md` (docs-manager riêng). `journal.auto` **true**. Không `--social`.

## The Brutal Truth

v0.0.48 suýt ship trên tree bẩn. Lần này tree sạch, ort sạch, không commit lạ. Nhẹ người đúng 30 giây — rồi nhìn `>>> FULL TURBO`.

1388/1388 **không phải** 1388 test chạy lại trên HEAD này. Hash khớp, turbo replay từ worktree `#226`. Brief không bắt `--force`. Ghi thẳng: gate xanh trên replay, không phải live re-exec. Tự lừa mình bằng wall 50s là ngu.

`ak plan resolve` lại chỉ leftover `260815-1443-5`. Cùng trap v0.0.48. Blindly finalize = đóng nhầm việc pending. #225 **cố ý** còn in-progress — phase 3 là ops force `6a156b2648e1713b2ca370c2`, không phải code. Đóng issue lúc promote là giấu việc.

Review 0/0 không phép màu. Ba beta đã đốt nit. Residual sống ở image live: T1 image down = 503; T2 miss key mới; T1 English không stamp bị #229 đẩy regen **không** cần bump guide schema. Một promote, ba hợp đồng cache. Không rollback “chỉ inventory”.

Pin `LEARNING_CONTENT_MODEL` từ v0.0.48 **vẫn còn**. Image mới default Flash. Quên pin = cùng bài cũ.

## Technical Details

- HEAD develop `4187883` vs `origin/main` `bf0293e`. Tester: 8 commits / 91 files (`+10270 / −231`). Reviewer product/docs: 44 files, **+2263 / −231** (trừ `plans/`).
- Tests: contracts **120**, web **202**, api **1066**. Wall **50.351s** (FULL TURBO replay). Typecheck 5/5, **5.764s** (cache miss `api` + `web`). 1 lần, 0 flake. Stack `SampleEssayFrameworkService.generateEntry` (`sample-essay-framework.service.ts:206`) = expected rethrow.
- E2E / `pnpm run check` / `test:ci` không chạy.
- `GUIDE_SCHEMA_VERSION` = `2026-08-16-v1`. `COLLOCATION_PROMPT_VERSION` = `2026-08-15-v1`. Essay key **`2026-08-18-v1`**.
- T1 HIT: hash + `isCurrentTask1VisualInventory`. Inventory `$set` only. G/C/E `$unset` đúng 1 field. T2 `createSampleSourceHash` omit `visualInventoryDigest`.
- Changelog ghi bump `0.0.49 → 0.0.50`; main vẫn `0.0.48`. Không bump thêm cho “khớp số”.

## What We Tried

- Sync `origin/main` bằng ort — sạch, giữ history 3 beta.
- Không bump version “cho đủ bước” — số đã đúng.
- Không finalize leftover; không đóng #225.
- Full workspace gate đúng command brief. Không e2e. Không `--force`. Không `--social`.

## Root Cause Analysis

Đây không phải hotfix 2 giờ sáng. Đây là quyết định **gộp 3 hợp đồng cache** thành một official promote: language gate, T1 stamp/inventory, T2 essay key. Đúng vì chúng tương tác — T1 English unstamped bị stamp #229 đẩy ra, không cần `GUIDE_SCHEMA_VERSION` bump. Sai nếu ai đọc `0.0.48 → 0.0.50` như patch nhỏ.

Plan leftover vẫn `pending` nên resolver chọn nó. Checklist vẫn thiếu “issue/PR cửa sổ có khớp plan resolve không?” — lần này lại skip bằng mắt.

Turbo replay xanh vì hash worktree #226 trùng HEAD. Đó là cache đúng, không phải bằng chứng process đã chạy trên máy này.

## Lessons Learned

- Ghi **FULL TURBO replay** vào journal/ship note. Đừng bán 1388 như live re-exec.
- `ak plan resolve` best-match ≠ plan cửa sổ. Đối chiếu #225/#228/#226 trước finalize. Leftover `260815-1443-5` skip lần 2.
- Không đóng #225 khi phase 3 còn ops. Code complete ≠ issue complete.
- Không bump schema guide để “dọn” English T1 — stamp inventory đã làm việc đó. Bump schema = đốt T2 guide không liên quan.
- Cấm fleet `--apply` prewarm. Lazy miss là lock.
- Pin `LEARNING_CONTENT_MODEL` trước image — bài v0.0.48 chưa hết hạn.

## Next Steps

- [x] Merge `origin/main` (PR #224 / `bf0293e`) vào develop, ort; HEAD `4187883`.
- [x] Không bump thêm — root đã `0.0.50`.
- [x] Tester 1388/1388 (FULL cache replay) + typecheck 5/5. Review 0/0.
- [x] Plan finalize skip (leftover `260815-1443-5` không thuộc cửa sổ).
- [x] Journal official ship (`journal.auto` true, no `--social`). AgentWiki publish skipped.
- [ ] Push `4187883` lên `origin/develop` nếu remote còn behind.
- [ ] Promote/merge develop → main + tag `0.0.50`.
- [ ] Sau API live: force-regen `6a156b2648e1713b2ca370c2` (phase 3 #225). Force chỉ live map `6a156b2648e1713b2ca370c6` + 1 T1 chart + 1 process.
- [ ] Canary: 1 T2 essay key `2026-08-18-v1` (check key/`generatedAt`, không chỉ HTTP 200); 1 T1 image reachable; 1 T1 invalid → 503.
- [ ] Không fleet prewarm / admin regen-all.
- [ ] Pin `LEARNING_CONTENT_MODEL` vẫn áp dụng (rollback = SET luna, không unset).
- [ ] #225 giữ in-progress đến khi force c2 xong. Changelog: docs-manager lo `docs/project-changelog.md`.
- [ ] E2E chưa chạy — xác nhận post-deploy nếu cần.

---

*Authority: chronological work record only — không thay thế product docs / ADR / runbook.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
