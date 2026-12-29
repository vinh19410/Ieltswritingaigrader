# Phase 2: Tài liệu

## Goal

Tài liệu vận hành và tệp env mẫu khớp với code mới.

## Tasks & Steps

### Task 2.1 — Env mẫu và tài liệu
- Goal: không còn hướng dẫn nào bảo đặt `LEARNING_CONTENT_*` hoặc kiểm tra `deepseek-v4-flash`.
- Target files: `apps/api/.env.example`, `apps/api-worker/.dev.vars.example`, `apps/api-worker/README.md`, `docs/deployment-guide.md`, `docs/docker-hub-vps-deploy-runbook.md`, `docs/cloudflare-migration-maintenance-runbook.md`, `docs/system-architecture.md`, `docs/project-changelog.md`.
- Steps:
  1. Xóa ba biến khỏi hai tệp env mẫu.
  2. Viết lại các mục mô tả nhà cung cấp cho học liệu và viết lại bài. Giữ nguyên các dòng lịch sử có ngày.
  3. Thêm mục changelog: hành vi mới, cách xóa ba biến cũ (sau khi bản mới chạy ổn; nếu chỉ thấy một nửa cặp khóa/địa chỉ thì đổi khóa đã gửi nhầm), đổi `OPENAI_MODEL` giờ đổi cả học liệu, #354 hết hiệu lực.
- Success criteria: DeepSeek chỉ còn trong ghi chép lịch sử và mục changelog mới.
- Verify: `git grep -nE "LEARNING_CONTENT_(MODEL|API_KEY|BASE_URL)" -- apps docs/docker-hub-vps-deploy-runbook.md docs/cloudflare-migration-maintenance-runbook.md docs/deployment-guide.md docs/system-architecture.md` chỉ in test kiểm tra biến cũ bị bỏ qua, câu nói biến đã bỏ, và dòng lịch sử có ngày. Soát thêm từng dòng của `git grep -niE "deepseek|Do not flip" -- docs apps/api-worker/README.md` theo cùng tiêu chí.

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
