---
title: Official ship v0.0.47 release
date: 2026-08-16
summary: "Promote develop -> main: v0.0.45 wrap writing-guide label iPad (PR #208, closes #207) + v0.0.46 Task 1 overview 2-3 cau dinh tinh khong so lieu, figure-lint fail-closed 3 lop (PR #211, closes #209) + v0.0.47 parse-on-read gate guide/sample Task 2 (PR #212, closes #210 — land GIUA ship session, rebase conflict plan dir lay ban completed); don stale untracked plan dir truoc fast-forward; 0 critical / 8 informational deferred."
---

# Official ship v0.0.47 release

# Ship chính thức: develop → main — v0.0.45 + v0.0.46 + v0.0.47

**Date**: 2026-08-16
**Severity**: Medium
**Component**: release promotion (develop → main), apps/web writing-guide UI, overview figure-lint (api + contracts), i18n teaching copy
**Status**: Resolved

---

## What Happened

Ship chính thức develop → main, release 3 fix đã merge vào develop:

- **v0.0.45 (PR #208, closes #207)**: wrap label writing-guide trên pane 3 cột hẹp của iPad. Files: `apps/web/writing-guide-panel.tsx`, `apps/web/writing-guide-section-primitives.tsx`; contract test container-query `apps/web/test/writing-guide-labeled-hint-wrap.test.ts`.
- **v0.0.46 (PR #211, closes #209)**: Task 1 overview bắt buộc 2–3 câu định tính, KHÔNG số liệu. Lint mới `ielts-writing-overview-figure-lint` fail-closed, verify ở 3 lớp: generation persist gate, GET fast-path (version `2026-08-16-v1`), provider-outage fallback. Rule structure validator `overview_specific_figures`. Update prompt grading + rewrite + sample-essay + writing-guide. Contracts bump `GUIDE_SCHEMA_VERSION`. i18n teaching copy en/vi.
- **v0.0.47 (PR #212, closes #210)** — land GIỮA ship session: parse-on-read gate cho stale Task 2 guide/sample caches. Guide hit = version match + sections parse qua framework hiện tại (`isCachedWritingGuideCurrent`/`isFreshGuide`); sample hit = hash match + `normalizeSampleEssaySections`; cache 3-part → miss → `generateOnDemand` thay vì 503; legacy task2 chỉ serve khi `toResponse` OK; fail-fast `unsupported task` trước mọi AI call chặn vòng lặp paid regen. Root version 0.0.47.

Diễn biến session ship:

1. Local develop tụt sau origin/develop 2 commits. Local còn bản copy untracked **STALE** của task-1 plan dir — trong khi PR #211 đã commit bản hoàn chỉnh cùng path. Backup vào `/tmp/ship-stale-plan-backup`, discard bản stale, fast-forward sạch.
2. origin/main chỉ chứa merge commit PR #206 → merge origin/main vào develop (ort, clean).
3. Artifacts chưa commit kèm ship commit: `plans/260723-1201` plan.md update blockedBy (task1 plan thay thế decision 3 của nó), plan dir mới `plans/260816-2032-task-2-missing-conclusion` (planning cho issue #210), prewarm learning-content run reports (20260816-205049), task2-conclusion redteam + researcher reports, task2-conclusion plan journal.
4. Push bị reject: PR #212 (fix #210) land vào origin/develop giữa chừng. Rebase dính conflict add/add trên 3 file plan dir task2 — bản origin là bản completed post-implementation → resolve theo bản theirs, amend docs/journal/commit message cho khớp scope mới (3 fixes thay vì 2).

## The Brutal Truth

Lần ship trước (v0.0.43) dính uncommitted foreign work giữa chừng ship. Lần này lại dính stale untracked plan dir chặn fast-forward. Cùng một class lỗi — working tree không sạch trước ship — 2 lần liên tiếp. May là lần này chỉ là copy kế hoạch cũ chứ không phải code; nhưng thói quen "untracked thì vô hại" kéo dài sẽ sớm discard nhầm thứ thật, hoặc tệ hơn: giữ lại bản stale và đọc nhầm state kế hoạch.

## Technical Details

- `pnpm test` (lần 1, trước PR #212): **1193 passed / 0 failed / 0 skipped** (api 922, web 162, contracts 109).
- `pnpm test` (re-run force sau rebase, HEAD gồm PR #212): **1211 passed / 0 failed / 0 skipped** (api 940, web 162, contracts 109); các test parse-on-read gate của PR #212 đều xanh (reject Task 2 cache thiếu conclusion, regen version-current cache fail parse, fail-fast non-enum task trước AI call, prewarm đếm cache thiếu conclusion là failed).
- `pnpm run typecheck`: **5/5 success, 0 lỗi TS** (cả 2 lần; blog chỉ astro hints pre-existing).
- E2E không chạy (cần live MongoDB + servers).
- Review pre-landing: **0 critical, 8 informational**, gồm: figure-lint regex backstop gaps (spelled-out ranges / digit-no-unit / abbreviations lọt lint — chấp nhận được vì chỉ là backstop sau prompt rule); `firstCleanTask1Fallback` không sort theo `generatedAt`; rewrite cache cũ re-serve không re-validate; source-grep contract test; IdeaChain duplicate container-query class; prompt rule readability; hardcoded VN strings (pre-existing).

## Root Cause Analysis

Session plan tạo plan dir local; PR #211 commit bản hoàn chỉnh cùng path đó; bản local cũ không ai dọn. Ship checklist thiếu bước rà untracked plan artifacts đối chiếu bản committed → stale copy tồn tại đến tận lúc fast-forward mới bị phát hiện.

## Lessons Learned

- Trước pull/ff trong session ship: `git status` + `git log --oneline -- <plan-dir>` để đối chiếu untracked vs committed. Stale → backup + discard, không tự tay merge nội dung.
- Fail-closed lint phải phủ mọi serving path — pattern 3 lớp của v0.0.46 (persist gate + fast-path version bump + outage fallback) là mẫu chuẩn cho lint kiểu này.
- Working-tree bẩn trước ship là lỗi lặp lại (v0.0.43, v0.0.46) — cần thành bước cố định trong ship gate, không phải may mắn bắt được từng lần.
- Push bị reject giữa ship = scope đổi: fetch xem commit mới TRƯỚC khi rebase, re-audit mọi artifact đã viết theo scope cũ (docs entries, journal, commit message, PR body draft) — conflict add/add plan dir lấy bản committed (post-implementation) làm chuẩn.

## Next Steps

- [x] v0.0.45 + v0.0.46 + v0.0.47 ship develop → main (PR #212 land giữa chừng, đã incorporate).
- [x] Issue #210 (Task 2 missing conclusion): đã implement + merge develop qua PR #212 giữa session ship này.
- [ ] 8 informational review findings deferred, đã document trong PR body.

---

*Authority: chronological work record only — không thay thế product docs / ADR / runbook.*

Status: DONE
Summary: Ship develop → main v0.0.45 (PR #208) + v0.0.46 (PR #211) + v0.0.47 (PR #212 land giữa chừng); 1211/1211 tests + typecheck sạch trên HEAD cuối; dọn stale plan dir trước fast-forward; 8 informational deferred.
Concerns/Blockers: E2E chưa chạy (cần live MongoDB + servers) — xác nhận post-deploy.

> Historical work record — not durable authority. Prefer docs/specs/ADRs for current decisions.
