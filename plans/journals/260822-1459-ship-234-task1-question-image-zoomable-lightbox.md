---
title: Ship 234 Task 1 question image zoomable lightbox
date: 2026-08-22
summary: "Promote develop -> main v0.0.52 (issue #234): Task 1 question-image dialog trong Writing Guide panel thanh zoomable/pannable lightbox (d7726a7 PR #235; 4e431e3 zoom-out below fit qua preset stops PR #236) - wheel + ctrl+wheel pinch, 2-finger pinch, double-tap toggle 2.5x, pan clamp, toolbar +/-/reset. Khong dependency moi; zoom math tach zoom-transform-helpers.ts + 21 unit tests. Pre-landing review 2 critical / 7 informational: C1 double-tap zoom-out touch unreachable (touchstart set panRef moi touch khi scale>1 -> tap branch dead), C2 touchActiveRef stale-true qua close trong 500ms touch-linger -> wheel zoom chet sau reopen; ca hai fix 5e6b2ab (panArmedRef lazy arming + flag reset cleanup). Fresh-run 1410/1410 unit (web 224, api 1066, contracts 120), typecheck 5/5 workspaces; E2E skip (khong e2e coverage cho lightbox). Web-only: no API, no cache bump, no DB migration. Version 0.0.51 -> 0.0.52, close #234 tren promote PR."
---

# Ship 234 Task 1 question image zoomable lightbox

# Ship: develop → main — v0.0.52 Task 1 Question Image Zoomable Lightbox

**Date**: 2026-08-22 14:57
**Severity**: Medium
**Component**: release promotion (develop → main), apps/web Writing Guide panel — essay-submission (issue #234)
**Status**: Resolved

---

## What Happened

Ship chính thức develop → main **v0.0.52** (issue #234). Window: mọi thứ trên develop kể từ v0.0.51. Một feature web thuần: **Task 1 question-image dialog trong Writing Guide panel thành zoomable/pannable lightbox**.

- **d7726a7** `feat(web): zoomable Task 1 question image lightbox` (PR #235, plan `plans/260822-1208-task-1-question-image-zoomable-lightbox`) — wheel zoom (kể cả ctrl+wheel trackpad pinch), 2-finger pinch, double-click/double-tap toggle (2.5x), drag pan clamp trong image bounds, toolbar +/-/reset với zoom %. **Không dependency mới** — Radix Dialog + CSS transform + pointer/wheel/touch handlers. Zoom math thuần tách `zoom-transform-helpers.ts` + unit tests.
- **4e431e3** `fix(web): allow zooming out below fit with preset zoom stops` (PR #236) — ZOOM_STOPS cho phép zoom-out dưới fit.
- **5949b89** merge origin/main vào develop.
- **5e6b2ab** `fix(web): keep double-tap zoom-out and post-reopen wheel zoom working` — fix 2 critical của pre-landing review (+24/−1 dòng, `zoomable-image-dialog.tsx`).
- **7f2a31b** `docs(reports)` review report.

## The Brutal Truth

Cả hai critical đều là **gesture logic bugs mà unit tests không thể bắt** — vì không có gesture test nào tồn tại (I5 acknowledged gap này ngay từ plan: manual verification defer sang beta). C1 đáng xấu hổ nhất: touchstart set `panRef` cho **mọi** touch khi scale > 1 → nhánh tap trong touchend thành dead code → double-tap zoom-out trên touch **không bao giờ chạy được**. Feature intent ghi rõ double-tap toggle — ship vậy mà chỉ toggle được một chiều. "Defer manual verification" trong thực tế nghĩa là **chưa ai verify gì cả** cho đến khi reviewer trace tay từng nhánh. May fix rẻ (~5 dòng logic: `panArmedRef` lazy arming sau `TAP_SLOP_PX`), nhưng không có pre-landing review thì đây là bug đụng trên device thật ở beta — tốn thêm 1 round-trip.

## Technical Details

- Component: `apps/web/src/app/components/essay-submission/zoomable-image-dialog.tsx` (620 dòng — I6); helpers `zoom-transform-helpers.ts`; consumer duy nhất `writing-guide-panel.tsx`.
- **C1**: touchstart 1 ngón khi `scale > 1` set panRef ngay → `wasPan` tại touchend luôn true → `toggleZoomAt` unreachable khi zoomed. Fix 5e6b2ab: `panArmedRef` set true trong touchmove khi `distance > TAP_SLOP_PX`, reset ở touchstart.
- **C2**: cleanup touch-effect chỉ `clearTimeout`, không reset `touchActiveRef` → dialog đóng trong cửa sổ 500ms touch-linger giữ flag true → reopen wheel handler preventDefault + drop mọi wheel event (kể cả chuột thật). Fix: reset flag trong listener cleanup.
- **I1-I7** (informational, documented not fixed): toolbar-pill wheel không capture (ctrl+wheel tại pill trigger browser page-zoom), epsilon `1e-9` trùng 3 chỗ, `clampScale` YAGNI params, không gesture tests, file 620 dòng, float strict-equality ở Reset button.
- Validation: `pnpm test` fresh-run **1410/1410** (web **224** gồm **21 lightbox tests mới**, api **1066**, contracts **120**); typecheck **5/5 workspaces**. E2E không chạy — pure web gesture feature, không có e2e coverage cho lightbox. Web-only: **no API surface, no cache-version bump, no DB migration**.
- Review: `plans/reports/reviewer-2026-08-22-official-ship-v0.0.52.md` — verdict DONE_WITH_CONCERNS, cả 2 critical fix pre-landing.

## What We Tried

- Gesture handling viết tay (wheel + 4 touch listeners `{ passive: false }` có chủ đích) thay vì kéo thêm lib zoom — đúng YAGNI, zero dependency mới.
- Tách zoom math thuần ra helpers để unit test phủ invariant (zoom-around-point, clamp 2 trục độc lập, preset stops 1↔0.9↔0.75) — phần test được làm đúng.
- Pre-landing review bắt C1/C2 trước merge thay vì đợi beta device verification.
- I1-I7 ghi nhận trong report, không fix — không mở rộng scope ship.

## Root Cause Analysis

C1/C2 cùng một gốc: **state arming timing trong gesture handlers** — eager state (set panRef tại touchstart; cleanup thiếu reset flag) thay vì lazy arming theo ngưỡng chuyển động. Gesture code không test được bằng renderToStaticMarkup (không dispatch được touch sequence thật), nên đúng/sai chỉ thấy khi trace tay từng nhánh — reviewer làm được, author thì mù vì vừa viết xong thấy "rõ ràng đúng". Gap thật sự: biết gesture không unit-test được mà không có manual trace checklist riêng cho wiring.

## Lessons Learned

- Gesture state phải **lazy arm theo ngưỡng** (TAP_SLOP_PX), không eager set tại touchstart — nếu không tap-vs-pan bị phân loại sai.
- Mọi flag ref trong listener effect cần reset trong **cùng cleanup** với việc clear timer — thiếu 1 dòng = stale flag sống sót qua close/reopen.
- "Manual verification deferred" = chưa verify gì cả. Với code không unit-test được, pre-landing diff review là tuyến phòng duy nhất — giữ nó.
- 21/21 unit tests pass không nói gì về gesture wiring; test math + review wiring là combo tối thiểu cho UI gesture work.

## Next Steps

- [x] d7726a7 lightbox + 21 unit tests (PR #235); 4e431e3 zoom-out below fit qua preset stops (PR #236).
- [x] Pre-landing review 2 critical / 7 informational; C1+C2 fix trong 5e6b2ab.
- [x] Fresh-run 1410/1410 unit + typecheck 5/5 workspaces.
- [ ] Promote PR develop → main: version bump root package.json **0.0.51 → 0.0.52** (patch), close **#234**. (AgentWiki publish skipped.)
- [ ] Beta manual gesture verification trên device thật: double-tap toggle 2 chiều, pinch, wheel sau reopen.
- [ ] I1-I7 informational khi có dịp đụng file: capture wheel trên toolbar pill, export SCALE_EPSILON, tách gesture hooks, bỏ YAGNI params.

---

*Authority: chronological work record only — không thay thế product docs / ADR / runbook.*

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
