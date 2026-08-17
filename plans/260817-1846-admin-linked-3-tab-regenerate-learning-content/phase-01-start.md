---
phase: 1
title: "Client force + mutation G→C→E"
status: pending
priority: P1
effort: "4h"
dependencies: []
---

# Phase 1: Client force + mutation G→C→E

## Overview

Web data layer: 3 hàm generate gửi `?force=true` khi pipeline linked gọi; 1 mutation tuần tự G → C → E; abort + resume từ bước fail; invalidate mỗi bước.

Context: [kongming](../../reports/kongming-260817-linked-3tab-regenerate.md), [researcher-01](../../reports/researcher-01-linked-regenerate-orchestration.md).

## Requirements

- Functional:
  - `regenerateAdminQuestionWritingGuide|Collocations|SampleEssay(id, { force?: boolean })` — khi `force: true` thêm `?force=true`. Default `false` để không mở force cho caller khác (không còn caller UI per-tab sau phase 2).
  - `regenerateAllLearningContentMutation`: sequential force G → C → E. Stop tại bước đầu fail. Trả/ghi `failedStep: 'writing-guide' | 'collocations' | 'sample-essay' | null`.
  - Retry cùng mutation: bắt đầu từ `failedStep` (hoặc G nếu chưa chạy). **Không** force lại bước đã 200 trong lần đó.
  - Success + error: `invalidateAllSurfaces` sau **mỗi** bước (tab refetch) và khi abort.
  - Toast: bước đang chạy / dừng ở đâu / "Đã tạo lại 3 nội dung theo framework hiện tại."
  - Published + abort sau G: toast cảnh báo visitor có thể lazy-gen essay lệch (C version-current, public không force C).
- Non-functional:
  - Không endpoint mới. Không đụng GET/PATCH. Không forward `force` vào deps của `generateOnDemand`.
  - 1 `isPending` ôm cả chuỗi (phase 2 dùng làm `generateBusy`).

## Architecture

```
confirm → regenerateAllLearningContentMutation
  → POST .../generate-writing-guide?force=true
  → POST .../generate-collocations?force=true
  → POST .../generate-sample-essay?force=true
  → invalidateAllSurfaces mỗi hop
```

Throttle: 3 handler = 3 bucket (`controller.ts:61,312-366`). 1 chain không 429. Essay 409 deps không xảy ra nếu G+C vừa force-200.

Resume: nhớ step 200 trong closure/state của lần chạy (in-memory). Reload trang = bắt đầu lại từ G (chấp nhận; YAGNI persist).

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts` (`regenerateAdminQuestion*` ~812-852)
- Modify: `apps/web/src/app/hooks/use-admin-question-mutations.ts` (thêm 1 mutation; 3 mutation lẻ có thể giữ nội bộ cho pipeline hoặc xóa export nếu phase 2 không dùng)
- Create: `apps/web/src/app/hooks/use-admin-question-mutations-regenerate-all.test.ts` (hoặc cạnh file hook theo convention web test)

## Implementation Steps

1. Thêm `force?: boolean` vào 3 client fn; append query chỉ khi true. Không đổi default.
2. Viết test hook trước: 3 fetch đúng thứ tự + `force=true`; G fail → 0 C/E; G 200 + C fail → 0 E + invalidate; retry không gọi lại G; 3×200 toast success.
3. Implement `regenerateAllLearningContentMutation` + `failedStep`.
4. Toast bước / partial / published warning (đọc `status` từ caller hoặc question cache `["admin","question",id]`).
5. `pnpm --filter @writebuddy/web typecheck` xanh.

## Success Criteria

- [ ] Pipeline luôn gửi `?force=true` trên 3 POST
- [ ] Mid-chain fail không gọi bước sau; resume không force lại bước 200
- [ ] Invalidate prefix `question-surface` sau mỗi bước và onError
- [ ] 3 mutation export cũ không còn là đường UI (phase 2 gỡ); nếu còn export, không được gọi từ tab
- [ ] Typecheck + hook test xanh

## Risk Assessment

- Quên `force` → no-op khi current. Signal: test URL không có `force=true`. Response: fail test, không ship.
- Retry đốt lại G. Signal: mock G gọi 2 lần sau C fail. Response: resume từ C.
- Token Clerk hết giữa chuỗi. Signal: 401 bước 2. Response: stop, invalidate, toast; user bấm lại (có thể force G lần 2 — chấp nhận).
