# Journal: local prewarm CLI for Task 1/2 learning content (2026-08-16)

## Context

Cần script chạy local để prewarm toàn bộ learning content (writing guide, collocations, essay mẫu) cho Task 1 + Task 2 trước khi user dùng, với tracking per-question success/failed/error. Repo đã có 2 lệnh prewarm đơn-loại (`prewarm:writing-guide`, `prewarm:sample-essay-framework`) nhưng thiếu: prewarm collocation, orchestrator tổng hợp theo đúng thứ tự phụ thuộc, và tracking per-question có reason (lỗi guide prewarm bị nuốt message).

## Decisions

- ** nest-commander command thay vì tsx script standalone**: tái sử dụng DI (DatabaseModule, WritingQuestionsModule) + env loading sẵn có của `CommandsModule`; đúng pattern 2 lệnh prewarm hiện hữu.
- **Phase order guide → collocations → essay là load-bearing**: `createSampleSourceHash` digest cả `writingGuide` lẫn `collocationSuggestions` (kèm generatedAt) — prewarm essay sau khi 2 cache tươi là điều kiện hash ổn định, tránh regenerate lãng phí.
- **`failed` vs `error`**: domain/validation failure (`ValidatedWritingGenerationError`, thiếu ảnh Task 1, serve-stale, question not found) = `failed` — deterministic, cùng input sẽ fail lại; `OpenAI.APIError` = `error` — provider/infra, đáng retry. Phân loại bằng error type, không string-match.
- **Collocation prewarm phải re-read doc sau generate**: serving path có serve-stale (fail regenerate nhưng vẫn trả stale cache, không throw) — prewarm mục tiêu là cache fresh nên phải verify version sau khi generate; không vậy sẽ ghi nhận success sai.
- **Local-only guard đặt trong service, không phải command**: `NODE_ENV=production` → throw ngay đầu `prewarmAll` — test unit được và che cả dry-run lẫn apply.
- **In summary JSON ra stdout TRƯỚC khi write report file**: sweep 762 câu × 3 loại có thể tốn hàng giờ AI calls; nếu report dir không ghi được, totals vẫn đến được user (records chỉ tồn tại in-memory + report file, nên thứ tự in quyết định mất hay còn).

## Lessons

- `delete process.exitCode` throw TypeError trên Node hiện đại (accessor property) — reset bằng gán `undefined`.
- node:test runner chạy các `it` trong cùng describe song song trong một số cấu hình — các test đụng shared state (`process.exitCode`) phải gộp tuần tự trong 1 test.
- Dry-run inventory collocation chỉ check version (không parse) — chấp nhận sai lệch edge với cache bị corrupt; apply path làm full check và sẽ surface lỗi. Trade-off documented trong code.
- Pre-existing type error ở `writing-guide-prompt-builder.test.ts:119` (commit 2baa67df) khiến `pnpm typecheck` fail trên develop trước thay đổi này — không phải scope, chưa fix.

## Outcome

- CLI: `pnpm --filter @writebuddy/api prewarm:learning-content [-- --apply --task task1 --batch-size 2 ...]`
- Dry-run mặc định (0 AI call); apply ghi report JSON+MD vào `plans/reports/prewarm-learning-content-<ts>.*`, exit non-zero khi có failed/error hoặc report write fail.
- 899/899 test pass (12 mới), guard + dry-run verify live trên dev DB (762 câu hỏi published).
