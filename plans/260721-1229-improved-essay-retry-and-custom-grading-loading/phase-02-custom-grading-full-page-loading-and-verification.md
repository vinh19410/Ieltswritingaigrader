---
phase: 2
title: "Overlay custom và verification"
status: completed
priority: P2
effort: "2h"
dependencies: [1]
---

# Phase 2: Overlay custom và verification

## Overview

Tách overlay grading đã có trong `EssaySubmission` thành component dùng chung, dùng variant fixed cho route đề custom và xác nhận cả textarea/upload đều khóa thao tác cho tới khi mutation settle.

## Requirements

### Functional

- Overlay custom phủ toàn viewport (`fixed`, z-index hiện hành), có spinner, copy loading và `role="status"`/`aria-live="polite"`.
- Dùng chung markup với normal submit; normal submit vẫn dùng overlay theo container.
- Khi `useGradingSubmission().isPending` true, route `/questions` render overlay fixed và tiếp tục truyền `isCustomGrading` để form khóa input.
- Success vẫn redirect `/results`; error vẫn toast và overlay tự biến mất khi mutation settle.
- Chặn double-submit: guard trong `useGradingSubmission` (`if (mutation.isPending) return`) trước `mutate` — overlay xuất hiện sau re-render nên không đủ một mình.

### Non-functional

- Không thêm dependency hoặc đổi API/payload.
- Không che/đổi flow quota; overlay chỉ là trạng thái pending.
- **Pointer lock only** (match EssaySubmission): overlay chặn pointer; form controls disabled. Không require `inert`/focus trap/sidebar lock (tránh scope creep).

## Architecture

```text
QuestionsRoute
  ├─ isPending → GradingInProgressOverlay fullPage
  └─ QuestionSelection(isCustomGrading=isPending)
       └─ CustomQuestionSetup disables task/prompt/essay controls

EssaySubmission
  └─ GradingInProgressOverlay container mode (existing visual behavior)

useGradingSubmission
  └─ submit/submitFile no-op when mutation.isPending
```

`grading-in-progress-overlay.tsx` dùng namespace `submission` và prop `fullPage?: boolean`; default giữ `absolute inset-0`, full page dùng `fixed inset-0 z-50`.

## Related Code Files

- Create: `apps/web/src/app/components/grading-in-progress-overlay.tsx`
- Create: `apps/web/test/grading-in-progress-overlay-classes.test.ts` (pure class mapping)
- Modify: `apps/web/src/app/components/EssaySubmission.tsx`
- Modify: `apps/web/src/routes/_app/questions.tsx`
- Modify: `apps/web/src/app/use-grading-submission.ts` (pending guard)
- Read/verify: `apps/web/src/app/components/custom-question-setup.tsx`

## Implementation Steps

1. Tạo `GradingInProgressOverlay` với spinner/copy/ARIA từ markup hiện tại; hỗ trợ container và viewport positioning; export pure class helper nếu cần test.
2. Thay markup inline trong `EssaySubmission` bằng component mới, giữ parent có `relative`.
3. Ở `QuestionsRoute`, render variant `fullPage` khi `isPending`; giữ `isCustomGrading`.
4. Guard `submit`/`submitFile` khi `mutation.isPending`.
5. Unit test class mapping `fullPage ? fixed : absolute`.
6. Smoke: mutation error/success clear overlay; typecheck + build.

<!-- Updated: Red Team 2026-07-21 - pointer-only NFR, pending guard, overlay unit test -->

## Todo

- [ ] Tạo overlay dùng chung với hai positioning modes.
- [ ] Reuse trong normal submit.
- [ ] Gắn fixed overlay ở custom question route.
- [ ] Smoke test success/error cho textarea và upload.

## Success Criteria

- [ ] `/questions?tab=custom` hiển thị full-page loading trong toàn thời gian grading.
- [ ] Form controls/button disabled khi pending; overlay chặn pointer (không claim keyboard lock toàn app).
- [ ] Double-submit custom grading no-op khi pending.
- [ ] `/submit`/`/submit/custom` giữ container overlay (absolute) không regression.
- [ ] Focused overlay class test + `pnpm --filter @writebuddy/web typecheck` + build pass.

## Validation Matrix

| Scenario | Expected |
|---|---|
| Custom typed essay → pending | Fixed overlay, spinner, no input interaction |
| Custom uploaded file → pending | Same overlay; file controls disabled |
| Grading success | Redirect `/results`; overlay removed with route change |
| Grading error | Toast remains; overlay removed; no stuck loading |
| Normal submit | Existing container overlay unchanged |

## Risk Assessment

| Risk | Impact | Mitigation |
|---|---|---|
| `fixed z-50` thấp hơn app shell/header | Overlay không phủ đủ | Smoke; giữ z-50 như EssaySubmission |
| Keyboard nav away mid-grade | Toast/redirect bất ngờ | Accept pointer-only (scope); mutation continues |
| Double-click before isPending | 2 grading POSTs | Guard in useGradingSubmission |
| Hai markup loading lệch copy | UX không nhất quán | Single overlay component |

## Security Considerations

Không thay đổi quyền truy cập, auth, quota hoặc nội dung essay; không log raw upload.

## Next Steps

`/ak:cook plans/260721-1229-improved-essay-retry-and-custom-grading-loading/plan.md` (worktree feature branch).
