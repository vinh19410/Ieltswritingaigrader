---
phase: 4
title: "Prewarm Command And Rollout"
status: completed
priority: P1
effort: "0.5d"
dependencies: [2]
---

# Phase 4: Prewarm Command And Rollout

## Overview

Command `prewarm-writing-guide` (mẫu `prewarm-sample-essay-framework`): dry-run kiểm kê → `--apply` fill cache theo `GUIDE_SCHEMA_VERSION`. Chạy prod TRƯỚC khi release FE để tránh cold-cache storm (bài học vụ 503). Không có activate/rollback (versioned cache tự regen + fallback tĩnh).

## Requirements

- Functional: dry-run đếm `{total, cached, wouldGenerate}` cho câu published; `--apply` generate + persist câu thiếu/khác version.
- Functional: scope Task 2 published (Task 1 tùy chọn — mặc định gộp cả 2 vì generic-wrap rẻ; xác nhận khi biết cost).
- Non-functional: dedupe in-flight; log `ai_usage`; an toàn chạy lại (idempotent theo version).

## Architecture

- Modify `apps/api/src/writing-questions/writing-guide.service.ts`: thêm `prewarmGuides(apply: boolean)` — query `writing_questions` status published, mỗi câu: nếu `writingGuide.version === GUIDE_SCHEMA_VERSION` → cached, else wouldGenerate/generate qua `prewarmQuestion` (đã tách ở P2). Trả summary `{total, cached, generated, failed, wouldGenerate}` (mẫu `prewarmFramework` sample-essay:60).
- Create `apps/api/src/commands/prewarm-writing-guide.command.ts` (nest-commander, mẫu `prewarm-sample-essay-framework.command.ts`): flags `-a,--apply`. In JSON summary. KHÔNG cần `--version/--activate/--rollback`.
- Modify `apps/api/src/commands/commands.module.ts`: đăng ký command + đảm bảo `WritingGuideService` providable trong CLI context (kiểm module deps: cần `MONGO_DB`, `ConfigService`, `AiUsageLogService`).

Rollout (runbook, không phải code) — **thứ tự BẮT BUỘC: API → prewarm ngay → web**. Không có "deploy đồng thời" ở repo này: API auto-deploy khi push main (`deploy-api.yml`), web là static Vite bundle **deploy tay** (docs/deployment-guide.md) → luôn có skew window. FE cũ nhận kind mới KHÔNG crash (AIGuide optional-safe, verified), nhưng trong window mọi request Task 2 sẽ lazy-regen (version mismatch) = mini cold-cache storm → phải prewarm NGAY sau deploy API, không trì hoãn.

1. Deploy API prod TRƯỚC (contract mới).
2. Chạy dry-run prod: đếm wouldGenerate (giải Open Question #1 về cost).
3. Chạy `--apply` prod NGAY (off-peak), một lượt hoặc theo lô nếu cost lớn (Open Question #2).
4. **Spot-check ngẫu nhiên N guide** sau `--apply`: đọc content coi có ký tự non-Vietnamese leak / cấu trúc lỗi TRƯỚC khi release FE (rủi ro #1 cached vĩnh viễn).
5. Sau khi cache đầy + spot-check sạch → deploy web (FE mới).
6. Theo dõi `ai_usage_log` type `writing_guide` success=false.

Lệnh:
```bash
pnpm --filter @writebuddy/api <cli> prewarm-writing-guide            # dry-run
pnpm --filter @writebuddy/api <cli> prewarm-writing-guide --apply    # generate + persist
```
(Tra script CLI thực tế trong `apps/api/package.json` khi implement — mẫu `import:writing-questions`.)

## Related Code Files

- Create: `apps/api/src/commands/prewarm-writing-guide.command.ts`
- Modify: `apps/api/src/writing-questions/writing-guide.service.ts` (prewarmGuides summary)
- Modify: `apps/api/src/commands/commands.module.ts` (register)
- Verify: `apps/api/package.json` scripts (thêm script CLI nếu cần, mẫu prewarm-sample-essay nếu đã có)

## Implementation Steps

1. Thêm `prewarmGuides(apply)` + summary vào service.
2. Viết command + đăng ký module + (nếu cần) script package.json.
3. Test: `prewarmGuides` dry-run đếm đúng với mock collection (cached vs wouldGenerate theo version).
4. Dry-run trên DEV trước (không đụng prod) để verify đếm.
5. api test + typecheck xanh; ghi runbook vào response cuối / docs nếu cần.

## Success Criteria

- [ ] `prewarm-writing-guide` dry-run in summary đúng (total/cached/wouldGenerate).
- [ ] `--apply` fill cache; chạy lại → tất cả `cached` (idempotent).
- [ ] Command đăng ký, chạy được qua CLI.
- [ ] Rollout theo thứ tự: API → prewarm ngay → spot-check → web.
- [ ] Spot-check N guide sau prewarm: không có ký tự non-Vietnamese / cấu trúc lỗi.
- [ ] api test + typecheck xanh.

## Risk Assessment

- **Rủi ro:** cold-cache storm nếu release FE trước prewarm (mỗi user đầu chờ 20-60s / ăn lỗi reasoning model). **Tín hiệu:** latency cao + success=false lúc launch. **Phản ứng:** BẮT BUỘC prewarm prod trước release (bài học 503); fallback tĩnh là net an toàn.
- **Rủi ro:** cost prewarm ~760 câu × ~12k token một lượt. **Tín hiệu:** hóa đơn AI. **Phản ứng:** dry-run đếm trước; chạy theo lô ưu tiên câu có traffic nếu cần (Open Question #2).
- **Rủi ro:** CLI context thiếu provider cho `WritingGuideService`. **Tín hiệu:** Nest DI lỗi lúc chạy command. **Phản ứng:** import đúng module/providers (mẫu prewarm-sample-essay-framework đã chạy được).
