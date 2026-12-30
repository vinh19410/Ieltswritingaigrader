# Phase 4: E2E, tài liệu và bằng chứng

## Goal
Có bằng chứng cho từng tiêu chí nghiệm thu.

## Files to Create or Modify
- Create: `tests/e2e/learn-module.spec.ts`, `tests/e2e/helpers/learn-mock-routes.ts`
- Modify: `docs/codebase-summary.md`, `docs/system-architecture.md`, `docs/project-changelog.md`, `docs/design-guidelines.md` (chữ viết tay), `README.md`

## Tasks & Steps

### Task 4.1 — E2E có API giả lập
- Đi hết từng bài; nộp hai bản nháp; hết lượt; tải lại giữa bài; 390/820/1440, sáng và tối, không cuộn ngang.
- Verify: `pnpm exec playwright test tests/e2e/learn-module.spec.ts` exits 0.

### Task 4.2 — Chạy thật ở máy với Worker và D1 cục bộ
- Verify: đăng nhập, học Bài 1.1, tải lại thấy tiến độ.
- Trên staging sau khi merge: menu có badge, `/learn` mở thẳng trả 200, nộp thật bài chấm 1 bằng tài khoản thử (AI thật), hạn mức giảm đúng 1, Lịch sử bài nộp không đổi. Prompt chấm chưa gặp AI thật trước bước này.

### Task 4.3 — Tài liệu
- Verify: `pnpm run test:ci` exits 0.

## Failure Protocol
If any Verify step does not meet its stated pass condition, STOP this phase.
Do not improvise a fix, retry blindly, or reason around the failure.
Spawn the `kongming` subagent for next-step counsel and pass:
- the phase and task id,
- what you attempted (the steps you ran),
- the exact command and its full output, with secrets, tokens and personal
  data redacted and each redaction named,
- the pass condition it failed to meet.
Apply kongming's guidance, then re-run the Verify step.
If `kongming` cannot be spawned in this environment, STOP and report the same
failure evidence to the user. Never continue by self-reasoning.
