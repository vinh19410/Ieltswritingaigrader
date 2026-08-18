---
title: Official ship v0.0.48 release
date: 2026-08-18
summary: "Promote develop -> main v0.0.48: 5 beta da merge (#215/#217/#219/#221/#223). Tree sach, ort merge origin/main (#213/#206), khong bump them. 1330/1330 + typecheck 5/5, review 0/0. Plan finalize skip leftover 260815-1443-5. Ops pin LEARNING_CONTENT_MODEL truoc image dau."
---

# Official ship v0.0.48 release

# Ship chính thức: develop → main — v0.0.48

**Date**: 2026-08-18
**Severity**: Medium
**Component**: release promotion (develop → main), admin learning-content write path (list count, edit page, generate/review, linked regenerate, model isolation)
**Status**: Resolved

---

## What Happened

Ship chính thức develop → main, **promote 5 beta đã merge sẵn** — không land feature mới giữa session:

- **#214 / PR #215** — admin questions list `submissionCount` (submitted-attempt count) + index `essays.questionId` + canonicalize id lúc submit.
- **#216 / PR #217** — trang edit riêng `/admin/questions/$questionId` + GET/PATCH learning surfaces **0 AI**. Issue **đã closed**.
- **#196 / PR #219** — admin generate/review AI surfaces trước publish (409 archived / thiếu deps, `?force=true`).
- **#220 / PR #221** — linked 3-tab regenerate G→C→E force, mutex in-flight, resume-from-fail.
- **#222 / PR #223** — tách learning content sang DeepSeek V4 Flash (`LEARNING_CONTENT_MODEL`); grading giữ `OPENAI_MODEL`.

Diễn biến session:

1. Working tree **sạch**.
2. Merge `origin/main` vào develop bằng **ort** — 2 merge commits **#213 / #206**. Sau đó develop **28 commits ahead main**, **3 ahead `origin/develop`**.
3. **Không bump version thêm**: develop đã `0.0.48`, main `0.0.47`. Cùng convention ship official lần trước. `@writebuddy/api` / `@writebuddy/web` vẫn `0.0.41` (pattern monorepo cũ — không đụng cửa sổ này).
4. Gate: `CI=true TURBO_UI=stream pnpm test` **1330/1330**; `pnpm run typecheck` **5/5**. E2E không chạy.
5. Review combined landing: **0 critical, 0 informational**.
6. `ak plan resolve` best-match là leftover `Ieltswritingaigrader/260815-1443-5` (sample-essay lazy gen, **pending**) — **không phải cửa sổ này**. Plan finalize **skip**. Feature plans 214/216/196/220/222 đã `status: completed`.
7. Không có `CHANGELOG.md`. Changelog dự án là `docs/project-changelog.md` (docs-manager update riêng). Journal pref **true**. Không `--social`.

## The Brutal Truth

v0.0.47 suýt ship trên tree bẩn + PR đáp giữa session + rebase conflict plan dir. Lần này tree sạch, ort sạch, không có commit lạ đáp giữa chừng. Nhẹ người đúng 30 giây — rồi dính trap khác.

`ak plan resolve` chỉ thẳng leftover sample-essay `260815-1443-5`. Nếu blindly finalize, đóng nhầm việc pending không liên quan cửa sổ admin. Tooling "best-match" không phải authority. Năm plan thật đã `completed`; việc còn lại là **không đụng** plan chết.

Review 0/0 cũng không phải phép màu. Năm beta PR đã đốt hết nit. Residual thật nằm ở ops: image `0.0.48` đầu tiên mà quên pin `LEARNING_CONTENT_MODEL` thì code **default Flash**. Official `api.deepseek.com` thiếu `LEARNING_CONTENT_API_KEY` → constructor throw, API **không boot**. Rollback là **SET luna**, không phải unset. Năm feature một promote — không rollback được "chỉ model" mà giữ edit page.

## Technical Details

- HEAD develop `c86053f` vs `origin/main`. Tester: 28 commits / 151 files. Reviewer product/docs: 78 files, **+6820 / −917**.
- Tests: contracts **120**, web **202**, api **1008**. Wall **48.975s**. Typecheck 5/5, **7.331s**. 1 lần chạy, 0 flake. Stack `SampleEssayFrameworkService.generateEntry` (`sample-essay-framework.service.test.ts:404`) là expected rethrow.
- E2E / `pnpm run check` / `test:ci` không chạy.
- `LEARNING_CONTENT_MODEL` **không** fallback `OPENAI_MODEL` (`learning-content-openai-runtime.ts:37`). Official DeepSeek từ chối `OPENAI_API_KEY`. Unset model không crash boot; cache hit vẫn serve. Cache stamps không đổi (`GUIDE_SCHEMA_VERSION=2026-08-16-v1`).
- Linked regen là orchestration web: 3 POST `?force=true`, không mega-endpoint. Public GET vẫn filter `status: 'published'`.
- Ops note đã có trong deploy runbook: pin hoặc confirm model **trước** image `0.0.48` đầu.

## What We Tried

- Sync `origin/main` bằng ort thay vì rebase 28-commit window — sạch, giữ history beta.
- Không bump version "cho đủ bước" — số đã đúng.
- Không finalize plan leftover dù resolver chọn nó.
- Full workspace gate, không subset. Không e2e (theo brief). Không `--social`.

## Root Cause Analysis

Đây không phải hotfix 2 giờ sáng. Đây là quyết định **gộp cả write-path admin learning-content** thành một official promote: list count, edit 0-AI, generate, linked force, model isolation. Đúng vì các bề mặt phụ thuộc nhau. Sai nếu ai đó đọc patch `0.0.47 → 0.0.48` như "nhỏ".

Plan leftover còn `pending` nên resolver chọn nó. Ship checklist thiếu bước "issue/PR cửa sổ có khớp plan resolve không?" — lần này skip bằng mắt.

## Lessons Learned

- Working-tree sạch trước ship là **bước**, không phải may. v0.0.47 đã trả tiền; lần này hưởng.
- `ak plan resolve` best-match ≠ plan của cửa sổ ship. Đối chiếu #214/#216/#196/#220/#222 trước khi finalize.
- Model isolation fail-closed là đúng (không trộn key grading vào DeepSeek) nhưng dời rủi ro sang env. Pin trước pull image — đừng debug lúc container chết.
- Không bump version đã đúng số. Đừng làm đủ bước cho có.
- Review 0 informational sau 5 beta PR là tín hiệu process, không phải "không còn residual". Residual sống ở runbook.

## Next Steps

- [x] Merge `origin/main` (#213/#206) vào develop, ort sạch; develop 28 ahead main.
- [x] Không bump thêm — root đã `0.0.48`.
- [x] Tester 1330/1330 + typecheck 5/5. Review 0/0.
- [x] Plan finalize skip (leftover `260815-1443-5` không thuộc cửa sổ).
- [x] Journal official ship (pref true, no --social). AgentWiki publish skipped.
- [ ] Promote/merge develop → main + tag `0.0.48`.
- [ ] Trước image `0.0.48` đầu: pin hoặc confirm `LEARNING_CONTENT_MODEL` trên VPS. Rollback = SET luna, không unset.
- [ ] Smoke 1 generate T1+T2 published + 1 grading (`ai_usage_log.model`).
- [ ] Đóng #214 #196 #220 #222 khi mở official PR. #216 đã closed.
- [ ] Changelog: docs-manager cập nhật `docs/project-changelog.md` (không có `CHANGELOG.md`).
- [ ] E2E chưa chạy — xác nhận post-deploy nếu cần.

---

*Authority: chronological work record only — không thay thế product docs / ADR / runbook.*

Status: DONE
Summary: Official ship develop → main v0.0.48 promote 5 beta (#215/#217/#219/#221/#223); tree sạch, ort merge origin/main (#213/#206), không bump thêm; 1330/1330 + typecheck 5/5; review 0/0; plan finalize skip leftover 260815-1443-5.
Concerns/Blockers: E2E chưa chạy. Pin/confirm LEARNING_CONTENT_MODEL trước image 0.0.48 đầu — rollback là SET luna, không unset.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
