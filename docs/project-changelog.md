# Project Changelog

## 2026-12-30 (chưa phát hành)

- **Chuỗi tuần viết**: mỗi tuần có ít nhất 1 bài đã chấm và đủ từ (Task 1 từ 150 từ, Task 2 từ 250 từ) thì chuỗi dài thêm 1 tuần; lỡ một tuần thì về 0, kỷ lục vẫn giữ.
  - Tuần tính từ thứ Hai đến hết Chủ nhật theo giờ Việt Nam, theo lúc nộp bài chứ không theo lúc chấm xong. Bài viết lại đề cũ vẫn được tính.
  - `GET /tracking/streak` trên `apps/api-worker` tính trực tiếp từ các bài đã nộp, nên bài cũ được tính và không cần migration.
  - Kho đề có thẻ chuỗi tuần: Mèo Cam ngủ khi tuần này chưa viết, bốc lửa khi đã viết. Bài giữ được chuỗi mở màn hình ăn mừng một lần, trước trang kết quả. Sidebar và trang kết quả có huy hiệu chuỗi.
- **Mèo Cam trong web app là nhân vật 3D và biết chuyển động**: nhún nhảy ở trang kết quả, vẫy bút ở trang chủ và màn hình trống, gõ bút ở luật Full Test. Mỗi chuyển động chạy khoảng 4 giây rồi dừng; máy bật "giảm chuyển động" chỉ thấy ảnh tĩnh.
- Màn hình trống và bước cuối của onboarding hiện cả thân mèo, cỡ 112px thay cho 64px.
- Model 3D nằm ở `scripts/mascot`; cách render lại: [mascot guide](./mascot-guide.md#3d-version-web-app).

## 2026-12-30 (issue #370 — chưa phát hành)

- **Thêm mục "Học viết" (Beta)** (`apps/web`, `apps/api-worker`): Module 1 với 6 bài học tương tác và 2 bài chấm. Bài sau mở khi bài trước xong. Nội dung bài học chỉ có tiếng Việt, giao diện có cả hai ngôn ngữ.
- **Bài 1.2 giải thích rõ hơn vì sao câu nối sai**: nói thế nào là câu trọn vẹn, chỉ ra từng nửa câu và hiện câu đã sửa ngay dưới lời giải thích.
- **Bài chấm dùng chung lượt chấm trong ngày.** Mỗi draft tốn một lượt. Chấm lỗi thì trả lại lượt, gửi trùng không tốn thêm. AI chỉ gạch chỗ sai và gợi ý, không đưa câu sửa sẵn.
- **Nhắc học qua email** vào giờ học viên chọn của ngày hôm sau, mỗi lần chọn một email. Cần `EMAIL_FROM` và `WEB_APP_ORIGIN`.
- **Cần làm khi phát hành:** migration `0002_learn_module.sql` chỉ thêm bảng mới, nên bản Worker cũ vẫn chạy được sau khi migrate.
- **Mục này ẩn theo mặc định** (`apps/web`): chỉ hiện khi build web với `VITE_LEARN_ENABLED=true`. Khi ẩn, sidebar không có mục này và mọi địa chỉ `/learn` chuyển về `/questions`; API vẫn chạy và tiến độ đã lưu giữ nguyên. Staging đang bật, Production thì chưa. Cách bật ở `deployment-guide.md`, mục "Show or hide the writing course".

## 2026-12-30 (issue #368 — chưa phát hành)

- **Học viên chọn được cách viết bài trong phòng viết** (`apps/web`): "Từng phần" (bốn ô như trước, mặc định) hoặc "Tự do" (một ô, gõ liền mạch). Lựa chọn được nhớ trên trình duyệt đó. API không đổi.
- **Đổi cách viết không làm mất chữ.** Sang "Tự do", các phần được nối bằng một dòng trống. Về "Từng phần", bài được tách theo dòng trống, hoặc theo xuống dòng nếu không có dòng trống nào; đổi lại khi chưa sửa gì thì từng ô như cũ.
- **Bài Task 2 nhiều hơn bốn đoạn** khi tách ra thì các đoạn dư nằm ở Thân bài 2 và đoạn cuối vẫn ở Kết bài.

## 2026-12-30 (issue #366 — chưa phát hành)

- **Bảng xếp hạng được ẩn cho đến khi có đủ người dùng** (`apps/web`). Mục này không còn ở sidebar và `/leaderboard` chuyển về `/questions`. API và dữ liệu xếp hạng giữ nguyên.
- **Cách bật lại:** đặt biến `VITE_LEADERBOARD_ENABLED=true` cho từng environment trên GitHub rồi deploy lại web. Các bước ở `deployment-guide.md`, mục "Show or hide the leaderboard".

## 2026-12-29 (issue #356 — chưa phát hành)

- **Khóa AI không còn bị in ra log khi tạo hướng dẫn, collocation hoặc bài mẫu bị lỗi** (`apps/api-worker`). Có nhà cung cấp nhắc lại khóa trong câu lỗi 401. Mọi lệnh gọi AI qua SDK OpenAI của Worker giờ dùng chung một hàm tạo client; hàm này lọc khóa khỏi phản hồi lỗi trước khi lỗi được tạo ra. Không nhận ra được khóa đã bị cắt bớt hoặc mã hóa.
- **Cần kiểm tra log cũ:** tìm trong Workers Logs các dòng lỗi 401 của ba tính năng trên và dòng cảnh báo "Collocation generation failed". Nếu thấy khóa thì đổi khóa đó: `LEARNING_CONTENT_API_KEY` nếu bản cũ có dùng, nếu không thì `OPENAI_API_KEY`. Làm việc này trước khi xóa `LEARNING_CONTENT_*`.

## 2026-12-29 (issue #361, #354 — chưa phát hành)

- **Mọi tính năng AI dùng OpenAI, bỏ DeepSeek** (`apps/api-worker`, `apps/api`). Hướng dẫn viết, collocation, bài mẫu và viết lại bài không có ảnh dùng chung `OPENAI_API_KEY`, `OPENAI_BASE_URL` và `OPENAI_MODEL` (mặc định `gpt-6-luna`) với chấm bài.
- **`LEARNING_CONTENT_API_KEY`, `LEARNING_CONTENT_BASE_URL` và `LEARNING_CONTENT_MODEL` không còn được đọc.** Khóa của học liệu vì vậy không thể bị gửi sang nhà cung cấp khác (#354).
- **Cần lưu ý khi vận hành:** đổi `OPENAI_MODEL` giờ đổi cả học liệu. Kiểm tra ngay ba biến cũ: nếu chỉ thấy khóa hoặc chỉ thấy địa chỉ, hãy đổi khóa có thể đã bị gửi nhầm. Chỉ xóa chúng sau khi bản mới chạy ổn, vì bản cũ vẫn cần nếu phải quay lại. Các bước ở `deployment-guide.md`, mục "Learning content and rewrite model".
- Nội dung đã lưu giữ nguyên. Chi phí của các lần gọi DeepSeek trước đây vẫn hiện trong trang quản trị.

## 2026-12-29 (issue #359 — chưa phát hành)

- **CI không còn đỏ thỉnh thoảng với lỗi `TS2305` từ `@writebuddy/contracts`.** `build` của `apps/web` và `test` của `apps/api` không tự build lại gói dùng chung trong lúc task khác đang đọc; Turbo đã build trước. Có test canh để bước này không bị thêm lại.
- **Lệnh deploy web build `contracts` trước web** bằng `pnpm --filter @writebuddy/web... build`. Nếu Cloudflare còn tự build web từ `main`, lệnh build ở đó cần dùng cùng bộ lọc (runbook mục 5.1).
- **Sửa tài liệu về `pnpm deploy:web`:** lệnh này đưa thẳng lên Worker production, không phải Pages project như trước đây ghi. Không dùng lệnh này.

## 2026-12-29 (issue #349 — chưa phát hành)

- **"Xóa watermark" không còn ghi đè ảnh đề.** Mỗi lần chạy lưu ảnh ở một địa chỉ mới, nên học viên và AI không còn nhận ảnh cũ từ cache. Tệp cũ được giữ trên R2.
- **Crawl lại không thay ảnh do admin tải lên hoặc đã xóa watermark** (ảnh trong `writing-questions/manual/`).
- **Admin được hỏi trước khi chạy** nếu đề đang published và ảnh mới làm nội dung AI hết hạn, vì lượt truy cập công khai tiếp theo sẽ tạo lại nội dung đó (tốn chi phí AI).

## 2026-12-29 (issue #344 — chưa phát hành)

- **Khóa AI không còn bị lưu vào D1 khi chấm bài lỗi** (`apps/api-worker`). Có nhà cung cấp nhắc lại khóa trong câu lỗi 401; Worker giờ che khóa trước khi ghi `ai_usage_logs.error`, ở bước chấm bài, đọc ảnh hoặc PDF, và bài kiểm tra đầu vào. Chỉ che được khi khóa được nhắc lại nguyên văn.
- **Cần kiểm tra dữ liệu cũ:** bản sửa chỉ chặn lần ghi mới. Nếu `ai_usage_logs.error` đang có khóa, hãy đổi khóa trước rồi mới xóa dòng đó.

## 2026-12-29 (issue #345 — chưa phát hành)

- **Viết lại bài không có ảnh không còn gửi khóa AI sang nhà cung cấp khác** (`apps/api-worker`). Worker chỉ dùng `LEARNING_CONTENT_API_KEY` và `LEARNING_CONTENT_BASE_URL` khi có đủ cả hai. Thiếu cả hai thì dùng `OPENAI_API_KEY` và `OPENAI_BASE_URL` như trước.
- **Cần kiểm tra cấu hình:** nếu chỉ đặt một trong hai biến, viết lại bài không có ảnh sẽ lỗi cho tới khi đặt đủ hoặc bỏ cả hai. Khi đó cũng nên đổi khóa đã bị gửi nhầm: khóa học liệu nếu thiếu địa chỉ, `OPENAI_API_KEY` nếu thiếu khóa học liệu. Đặt cả hai dưới dạng Secret: biến thường chỉ đặt trên Dashboard bị xóa ở lần deploy sau.
- Hướng dẫn viết, collocation, bài mẫu và API trên VPS chưa đổi (issue #354).

## 2026-12-29 (issue #339 — chưa phát hành)

- **Viết lại bài Task 1 có ảnh không còn gửi khóa AI sang nhà cung cấp khác** (`apps/api-worker`). Khi không có `OPENAI_VISION_API_KEY`, Worker gửi `OPENAI_API_KEY` tới `OPENAI_VISION_BASE_URL`, rồi `OPENAI_BASE_URL`, rồi mới tới OpenAI chính thức. Trước đây Worker bỏ qua `OPENAI_BASE_URL`.
- **Cần kiểm tra cấu hình:** nếu `OPENAI_BASE_URL` là gateway không đọc được ảnh, hãy đặt `OPENAI_VISION_API_KEY`. Nếu không, bài viết lại sẽ lỗi, hoặc được viết mà không xem ảnh rồi bị lưu lại.
- Khóa bị nhà cung cấp nhắc lại trong thông báo lỗi khi viết lại bài được che trước khi lưu. API trên VPS không đổi.

## 2026-12-29 (issue #347 — chưa phát hành)

- **Không còn mất chữ khi gửi bình luận mới ở bài chia sẻ.** Ô viết bị khóa từ lúc bấm Gửi tới khi gửi xong, rồi viết tiếp được ngay, không phải chờ danh sách tải lại. Gửi lỗi thì ô mở khóa và giữ chữ.

## 2026-12-29 (issue #336 — chưa phát hành)

- **Ảnh đề thay mới luôn có địa chỉ mới.** `POST /admin/questions/upload-image` không còn ghi đè tệp cũ, nên học viên và AI không còn nhận ảnh cũ từ cache. Ảnh công khai chỉ đổi khi bấm Save; tệp cũ được giữ trên R2.
- **Nút "tạo lại 3 nội dung" chạy từ đầu khi đề hoặc ảnh vừa đổi**, thay vì tiếp tục từ bước lỗi. Đề đổi trong lúc đang tạo thì lượt đó dừng và báo.
- Đề crawl từ YouPass đã thay ảnh sẽ có thêm một bản nháp trùng ở lần crawl sau.

## 2026-12-29 (issue #335 — chưa phát hành)

- **Không còn mất chữ khi sửa bình luận ở bài chia sẻ.** Ô sửa bị khóa từ lúc bấm Lưu tới khi lưu xong, kể cả khi bấm Hủy rồi mở lại. Lưu lỗi thì ô mở khóa và giữ chữ; nếu đã bấm Hủy, trang vẫn báo lỗi.

## 2026-12-28 (issue #337 — chưa phát hành)

- **Trang mở đúng lúc deploy không còn trắng.** Khi không tải được tệp chính của app, trang tự tải lại tối đa 3 lần rồi hiện nút "Tải lại". Mã trong link đặt lại mật khẩu và đăng nhập Google được giữ lại.
- **Tệp không tồn tại trả 404** thay vì `200` kèm trang chủ. Route mới của `apps/web` phải có một dòng trong `apps/web/public/_redirects`; unit test sẽ báo nếu thiếu.
- **`Deploy staging` và `Deploy production` chờ bản web mới trả lời đúng 5 lần liên tiếp** (`scripts/check-web-release.mjs`) rồi mới đi tiếp.

## 2026-12-26 (v0.0.71 — chưa phát hành)

- **CI/CD cho Staging và production trên Cloudflare.** Mỗi push vào `develop` được kiểm tra, deploy API + web lên Staging rồi gắn tag `vX.Y.Z`. Workflow `Deploy production` nhận một tag đã qua Staging, chờ người duyệt rồi deploy đúng commit đó. Pull request vào `develop` và `main` có thêm CI.
- **Test e2e trên Staging thật** (`tests/staging`, `pnpm run test:e2e:staging`): đăng nhập, đăng xuất, kho đề, hướng dẫn, chấm một bài Task 2. `Deploy staging` chạy bộ này sau khi deploy; lỗi thì không gắn tag. Cần secret `E2E_USER_EMAIL` và `E2E_USER_PASSWORD` trong environment `staging`.
- `deploy-api.yml` chỉ còn chạy tay để redeploy image cũ của API trên VPS. Push vào `main` không còn build hay deploy API này.
- Production Cloudflare bị khóa tới khi đặt `PRODUCTION_CLOUDFLARE_ENABLED=true` lúc cutover.
- Cách cài đặt và vận hành: [deployment guide](./deployment-guide.md#staging-and-production-releases).

## 2026-12-25 (chưa phát hành)

- **Xoay dọc máy tính bảng không còn làm mất bài đang viết.** `ProductDeviceGuard` trước đây gỡ cả trang khi hiện thông báo xoay ngang, nên bài ở `/submit/*` bị xóa và đồng hồ chạy lại từ đầu. Nay trang đã mở chỉ bị ẩn: bài còn nguyên, đồng hồ (kể cả Full Test) vẫn chạy tiếp, và thông báo nói rõ bài vẫn còn. Trang mở lần đầu trên màn hình quá hẹp vẫn không được tải.

## 2026-12-25 (issue #323 — chưa phát hành)

- **Chuyển toàn bộ gửi email từ Resend sang Cloudflare Email Service**: đặt lại và xác minh mật khẩu, biên lai, nhắc gia hạn, báo cáo điểm. `apps/api-worker` dùng binding `EMAIL`; `apps/api` gọi REST API. Đã gỡ gói `resend`.
  - Biến mới: `EMAIL_FROM` (cả hai API), `CLOUDFLARE_EMAIL_API_TOKEN` (VPS). `CLOUDFLARE_ACCOUNT_ID` thành bắt buộc trên VPS. Bỏ `RESEND_API_KEY`, `RESEND_FROM_EMAIL`.
  - Worker không gửi email nào khi thiếu `EMAIL_FROM`. API trên VPS không khởi động khi thiếu token hoặc account ID.
- **Việc phải xong trước khi phát hành:** bật Email Sending cho `writebuddy.io.vn` và đặt biến. Các bước và lưu ý rollback: [deployment guide](./deployment-guide.md#email-cloudflare-email-service).

## 2026-12-24 (`feat/better-auth` — chưa phát hành)

- **Chuyển đăng nhập của `apps/web` và `apps/api-worker` từ Clerk sang Better Auth 1.7.31.** Chưa merge vào `develop`, chưa lên Staging hay production. API trên VPS (`apps/api`) không đổi và vẫn dùng Clerk.
  - API: Better Auth chạy trong Worker với năm bảng `auth_*` trên D1; có email + mật khẩu, Google, quên mật khẩu, giới hạn theo IP và Turnstile tùy chọn. Đã bỏ `/clerk-webhook` khỏi Worker; tin Discord khi có người đăng ký được gửi qua queue.
  - Web: gửi token bằng `Authorization: Bearer`; thêm trang quên/đặt lại mật khẩu, đổi ảnh qua `POST /user/avatar`, và "Mã tài khoản" ở trang Hồ sơ để cấp quyền admin.
  - D1: migration `0001_better_auth.sql` đổi `users.clerk_id` thành `users.auth_user_id` và xóa `leaderboard_user_identities`.
- **Chốt chặn phát hành web** (`scripts/check-web-auth-backend.mjs`): dừng bản build production khi API đích chưa có Better Auth.
- **Ảnh hưởng khi phát hành:** tài khoản Clerk không được chuyển sang, mọi người phải đăng ký lại, kể cả admin. API và web phải chuyển cùng một cửa sổ bảo trì. Không merge `develop` → `main` cho tới lúc đó. Quy trình: [runbook mục 5.3](./cloudflare-migration-maintenance-runbook.md#53-chuyển-mạch-active_backend--hono--rollback).

## 2026-11-12 (v0.0.70 — official promotion)

- Released **v0.0.70** to production (ships the develop window since v0.0.65). Chi tiết đầy đủ từng feature nằm ở các beta entry 2026-11-11 bên dưới; tóm tắt:
  - **Switch `OPENAI_MODEL` grading runtime defaults + pricing sang `gpt-6-luna`** (issue #281 / PR #282): `GRADING_DEFAULT_MODEL`/`VISION_DEFAULT_MODEL` = `gpt-6-luna`, `resolveSharedOpenAiModel` fallback thống nhất, `MODEL_PRICING` thêm `gpt-6-luna` ($0.10/$0.50) giữ nguyên `gpt-5.6-luna` cho cost attribution lịch sử.
  - **Log OpenAI token usage trong `FileExtractionService`** (issue #283 / PR #286): image OCR + PDF extraction ghi row `type: 'extraction'` vào `ai_usage_logs` qua fire-and-forget `AiUsageLogService.logUsage`, error payload sanitize qua `formatExtractionProviderError` (redact URL/`sk-`/`Bearer`/`data:` URI), 422 empty-response vẫn giữ billed tokens.
  - **Trim `OPENAI_API_KEY` + normalize blank `OPENAI_BASE_URL` fail-closed ở boot** (issue #284 / PR #288): shared `resolveOpenAiCredentials` throw khi key thiếu/whitespace cho 4 service, client ép `baseURL ?? OFFICIAL_OPENAI_BASE_URL` để không bao giờ đọc ambient `process.env.OPENAI_BASE_URL`.
  - **Align `GRADING_EVAL_MAX_COMPLETION_TOKENS` = 12000 với production budget** (issue #285 / PR #287): eval offline không còn bị cắt `finish_reason=length`; `generationConfigHash` đổi chủ ý, quy trình re-baseline đã ghi trong `docs/deployment-guide.md`.
- Validation: workspace unit **1608/1608** (api 1205, web 274, contracts 129, `node:test`), `pnpm test:ci` green (deploy-workflow contract + turbo build/typecheck **8/8**). Pre-landing promotion review (fresh-context): **0 critical / 6 informational** — DOCX empty-extract bị mask 422→500 trên code cũ đi ngang diff, eval test đọc source bằng regex phụ thuộc cwd, e2e mock hardcode `localhost:9000/9001`, docs mascot trỏ `assets/brand/mascot/` trong khi thư mục bị gitignore (assets lưu ngoài repo), `.zcodeignore` benign — tất cả non-blocking. Issues đóng trên promote PR: #281, #283, #284, #285. Không DB migration (`ai_usage_logs` không có `$jsonSchema` validator, index stats có sẵn); không đổi `packages/contracts`; `apps/web/src` không đổi trong cửa sổ.
- Deploy status: merge `be06094` kích hoạt `deploy-api.yml` (run #107) nhưng **fail trước khi job start vì billing GitHub Actions** (payments/spending limit). Đã chuyển cả 3 job sang runner `[self-hosted, Linux, X64]` + thêm workflow file vào `on.push.paths` (PR #290, commit `40a0601`); run #108 tự trigger đúng nhưng **fail ở `Log in to Docker Hub` vì máy runner chưa có Docker** (các bước trước gồm `pnpm run test:ci` full suite đều pass). Production **vẫn chưa nhận** image v0.0.70 — cần cài Docker Engine + buildx plugin trên máy runner, `sudo usermod -aG docker <runner-user>`, restart runner (`sudo ./svc.sh stop && sudo ./svc.sh start`; `appleboy/ssh-action` ở `deploy_production` là container action nên cũng cần Docker), verify `docker info`, rồi `gh run rerun 43153164885 --failed` và theo dõi tới xanh mới coi v0.0.70 là live.
- Kèm cửa sổ: full-test E2E suite (`tests/e2e/full-test.spec.ts` + `helpers/full-test-mock-routes.ts`), docs mascot Mèo Cam (`docs/mascot-guide.md`), rewrite `AGENTS.md` + ignore `.agentkit/`/`.omp/` (`f432bc0`). Merge `origin/main` vào `develop` (`9f7a989`) không đổi tree — `main` chỉ tách lịch sử qua merge commit PR #280.
- Bump workspace version **0.0.69 → 0.0.70** (official promotion to `main`).

## 2026-11-11

- Bump workspace version **0.0.68 → 0.0.69** (beta to `develop`).
- **Align `GRADING_EVAL_MAX_COMPLETION_TOKENS` with production `12000` budget** (issue #285): `GRADING_EVAL_MAX_COMPLETION_TOKENS` in `apps/api/src/grading-evals/call-grading-model.ts` now matches production `GRADING_MAX_COMPLETION_TOKENS = 12000` (exported from dependency-free `apps/api/src/grading/grading-openai-runtime.ts` and consumed by `GradingService`) so offline `gpt-6-luna` evaluations with Task 2 `logicAnalysis` and `sentenceCorrections` blocks no longer hit artificial `finish_reason=length` truncations. Unit tests pin two-sided outbound `max_completion_tokens: 12000` requests, `generationConfigHash` propagation, and single-match plain base-10 integer literal formatting required by `stamp-writing-framework-baseline.ts`. `docs/deployment-guide.md` documents that prior `8000`-token baselines fail closed at `gate:writing-framework` and must be re-stamped from updated `origin/develop` (`baseline:writing-framework`) alongside a fresh candidate run (`eval:writing-framework --baseline-runs`) on a subsequent commit/tree. Validation: workspace unit 1608/1608 (api 1205, web 274, contracts 129), `pnpm run test:ci` green.

## 2026-11-11 (v0.0.68)

- Bump workspace version **0.0.67 → 0.0.68** (beta to `develop`).
- **Trim `OPENAI_API_KEY` and normalize blank `OPENAI_BASE_URL` in API service constructors** (issue #284): extracted shared `resolveOpenAiCredentials(config)` in `apps/api/src/grading/grading-openai-runtime.ts` (sharing internal `resolveRequiredOpenAiApiKey` with `resolveVisionRuntime` so `resolveVisionRuntime` never reads `OPENAI_BASE_URL`) and wired `GradingService`, `FileExtractionService`, `OnboardingService`, and `Task1VisualInventoryService` constructors to trim surrounding whitespace on `OPENAI_API_KEY` / `OPENAI_BASE_URL`, fail closed at NestJS boot when `OPENAI_API_KEY` is missing or whitespace-only, normalize blank `OPENAI_BASE_URL` to `undefined`, and coalesce `OFFICIAL_OPENAI_BASE_URL` on client construction so `OpenAI` never bypasses `ConfigService` via ambient `process.env.OPENAI_BASE_URL`. Added `src/onboarding/*.test.ts` to `apps/api/package.json` `"test"` script plus 18 unit tests covering helper and constructor credential boundaries.

## 2026-11-11 (v0.0.67)

- Bump workspace version **0.0.66 → 0.0.67** (beta to `develop`).
- **Log OpenAI token usage in `FileExtractionService`** (issue #283): image OCR and PDF essay extraction calls now record `type: 'extraction'` usage rows in `ai_usage_logs` via fire-and-forget `AiUsageLogService.logUsage`, so extraction spend on the shared `OPENAI_MODEL` shows up in `/admin` usage and cost statistics (`AiUsageStatsService.getStats` still groups by `date × model`, so no aggregation change was needed). Each OpenAI call emits exactly one row — success rows carry `response.usage` token counts coerced through `toNonNegativeTokenCount`/`readExtractionUsageTokens` (finite non-negative integers; `total_tokens` falls back to `prompt + completion` when the gateway omits it), empty-text 422 rows keep their billed tokens with `failureCode: 'empty_response'`, and provider/transport failures log zero tokens with `failureCode: 'timeout' | 'provider'` (HTTP `408`/`504` classify as `timeout`) plus sanitized error text from `formatExtractionProviderError` — upstream `APIError` bodies, `OPENAI_BASE_URL` proxy URLs, bearer tokens, and `data:` URIs are redacted before persistence. `GradingController.submitFileGrading` now forwards the authenticated `userId` into `extractText(file, userId)` (blank/null falls back to `'system'`) so OCR cost is attributable per user. Local `.docx` (`mammoth`) and unsupported extensions emit no usage rows. No DB migration, no pricing change, no `/admin` UI change.

## 2026-11-11 (v0.0.66)

- Bump workspace version **0.0.65 → 0.0.66** (beta to `develop`).
- **Switch `OPENAI_MODEL` grading runtime defaults and pricing to `gpt-6-luna`** (issue #281): `GRADING_DEFAULT_MODEL` and `VISION_DEFAULT_MODEL` in `apps/api/src/grading/grading-openai-runtime.ts` now both default to `gpt-6-luna`. Shared helper `resolveSharedOpenAiModel` trims `OPENAI_MODEL` and falls back to `gpt-6-luna` across `GradingService`, `OnboardingService`, `FileExtractionService`, and `parseGradingEvalArgs`. `apps/api/.env.example` sets `OPENAI_MODEL=gpt-6-luna` (with `gpt-5.6-luna` / `gpt-4o-mini` rollback note). `MODEL_PRICING` adds `'gpt-6-luna': { input: 0.10, output: 0.50 }` per OpenAI GPT-6 Luna published rates while preserving `'gpt-5.6-luna'` (`$0.20 / $1.20`) so historical `ai_usage_logs` keep accurate cost attribution. Learning surfaces (`LEARNING_CONTENT_MODEL`, default `deepseek-v4-flash`) and watermark removal (`gpt-image-2`) remain unchanged.

## 2026-10-01

- Released **v0.0.60** to production (ships the develop window since v0.0.59): Discord notification on new Clerk user registrations (issue #262 / PR #263) — details below.
- Validation: workspace unit 1539/1539 (api 1153 incl. 22 new, web 258, contracts 128), `pnpm test:ci` green (deploy-workflow contract + turbo build/typecheck 8/8), pre-landing review: 2 critical found and fixed in this release (below), informational items documented non-blocking. No DB migration; no API contract change in `packages/contracts`.
- **Discord new-user notification** (issue #262 / PR #263): new public endpoint `POST /clerk-webhook` (`apps/api/src/notification/clerk-webhook.controller.ts`) receives Clerk `user.created` events, verifies the Svix signature fail-closed via `verifyWebhook` (`@clerk/backend/webhooks`, explicit `CLERK_WEBHOOK_SECRET`; missing/invalid signature or unset secret → 401), and best-effort POSTs a plain-text `[NEW USER]` message (email, name, Clerk ID, created time) to `DISCORD_WEBHOOK_URL` — the same channel as deploy notifications. `rawBody: true` enabled in `main.ts` for signature verification. User fields are sanitized (newline collapse, backtick strip, 64-char cap) and rendered in inline code; `allowed_mentions: { parse: [] }` blocks pings. Discord failures never fail the webhook response (5s timeout, status-only error logs). Other event types return 200 no-op.
- **Pre-landing fixes**: `Created` line now treats Clerk `created_at` as epoch milliseconds (was multiplied by 1000 → year 54383) and falls back to `khong ro` instead of throwing on out-of-range values (a throw would 500 and trigger Svix retries); Discord fetch-failure logs now record the error name only, so a misconfigured scheme-less webhook URL can no longer leak its token via `Failed to parse URL from …`. Test fixture switched to milliseconds; regression tests pin both.
- **Operator steps after API deploy**: set `CLERK_WEBHOOK_SECRET` + `DISCORD_WEBHOOK_URL` in the VPS API env, recreate the pinned API container, register `https://api.writebuddy.io.vn/clerk-webhook` (event `user.created`) in Clerk Dashboard, then verify with "Send test event" — see `docs/docker-hub-vps-deploy-runbook.md`.
- Bump workspace version **0.0.59 → 0.0.60**.

## 2026-08-30

- Released **v0.0.59** to production (ships the develop window since v0.0.58): neutral no-annotations empty state for the graded-essay card (issue #257 / PR #260) — details below.
- Validation: workspace unit 1519/1519 (api 1131, web 258 incl. 4 new, contracts 128), `pnpm test:ci` green (deploy-workflow contract + turbo build/typecheck 8/8), pre-landing review 0 critical / 5 informational (test-only locale-coverage gaps + pre-existing dead code — non-blocking). Browser retest on develop@f85f5f9: clean essay shows the neutral message, real-error essay keeps badge + inline highlights (`plans/reports/ui-retest-20260830-issue-257.md`). Web display layer only; no API contract change; no DB migration.
- **Neutral no-annotations empty state** (issue #257 / PR #260): prod v0.0.58 showed the misleading warning banner `grading.noMatchedAnnotations` ("Chưa khớp được chú thích inline trong bài") on clean essays — `AnnotatedEssaySection` rendered it whenever `matchedCount === 0`, but `matchedCount` is also 0 when the API ships `errors: []` (clean essay, or server-side quote alignment dropped every paraphrased quote — root cause verified in `alignGrammarErrorsToEssay`). Fix: the card now branches on `model.items.length === 0` and renders a neutral muted message from the new i18n key `grading.noErrorAnnotations` (vi + en, no warning icon, no banner); the legacy warning branch (`items > 0 && matchedCount === 0`) is preserved for pre-alignment results; matching behavior untouched. 4 new component tests pin all three branches plus real-locale-file integrity for both locales.
- Bump workspace version **0.0.58 → 0.0.59**.

## 2026-08-29

- Released **v0.0.58** to production (ships the develop window since v0.0.56): Task 1 body-paragraph comment data grounding (issue #251 / PR #253, released to beta as v0.0.57) and the Task 2 sample-essay 503 root-cause fix + observability (issue #252 / PR #254) — details below.
- Validation: workspace unit 1513/1513 (api 1131 incl. 7 new, web 254, contracts 128), `pnpm test:ci` green (deploy-workflow contract + turbo build/typecheck 8/8), pre-landing review 0 critical. Issues to close on the promote PR: #252, #255. No DB migration; no cache-version bump; grading-prompt change affects new generations only (existing cached grades/samples replay unchanged).
- **Task 1 body-paragraph comment data grounding** (issue #251 / PR #253): the `paragraphFeedbackGuidance` Task 1 branch now requires body1/body2 comments to name at least one actual figure the paragraph reports (copied exactly as the essay wrote it), flags missing data as the paragraph's main lack when a chart/graph/table visual carries numbers but the paragraph reports none, caps comments at ~60 words (`finish_reason=length` rejects the whole response and the retry budget is only 2 attempts), carves out map/process visuals (stages/spatial, no figure demands), keeps the overview qualitative both ways, and extends never-invent-numbers to the whole paragraphFeedback entry (comment + rewrite). Gating pinned by tests: rules present in Task 1, absent in Task 2.
- **Task 2 sample-essay 503 fix + observability** (issue #252 / PR #254): root cause was the model overshooting the 300-word ceiling on a "250-300" instruction — both generation attempts spent, generic 503 surfaced. Fix: generation-mode Task 2 word ceiling raised to 340 so a typical 330-385 overshoot stays repairable in one trim (coaching surfaces keep the official 300); validation issues now serialize with measured deviation (`word_over_max(342 vs <=340)`) via `formatWritingStructureIssue` so the repair prompt and `ai_usage_logs.error` show how far output missed the band; the repair instruction quotes measured overshoot ("from 342 words to at most 330; trim examples, not whole ideas"); and the writing-questions controller logs the full `error.cause` chain (`logSurfaceFailure`, up to 5 causes) instead of one bare message line. Failure-mode documented in `docs/deployment-guide.md` with the `ai_usage_logs` diagnosis query.
- Bump workspace version **0.0.57 → 0.0.58**.

## 2026-08-28

- Released **v0.0.56** to production (ships the develop window since v0.0.55): writing-guide Task 2 template-echo guard (issue #248 / PR #249) — details below.
- Validation: workspace unit 1506/1506 fresh-run (api 1124, web 254, contracts 128), typecheck 5/5 (forced clean), pre-landing review 0 critical / 7 informational (all documented non-blocking trade-offs in `plans/260827-2035-writing-guide-template-echo-guard/`). Issue to close on the promote PR: #248. `packages/contracts` change is comment-only (no public response shape change); no DB migration.

- **Writing-guide Task 2 template-echo guard** (issue #248 / PR #249): the Task 2 guide system prompt's example values are neutralized to position descriptors so the model can no longer copy them verbatim into generated guides — new `apps/api/src/writing-questions/writing-guide-task2-template-example.ts` splits `TASK2_TEMPLATE_EXAMPLE_VALUES` (render) from `TASK2_TEMPLATE_LEGACY_ECHO_ANCHORS` (detection of caches generated from the old placeholders). A Task 2-only `template_echo` detector (`apps/api/src/writing-questions/writing-guide-echo-detector.ts`) runs inside the shared parse path (`parseGeneratedWritingGuide`), so existing echoed caches self-invalidate at read time and lazy-regen — `GUIDE_SCHEMA_VERSION` deliberately stays `2026-08-16-v1` (no mass regen). Fresh generations that still echo get the shared repair instruction via the issue code `WRITING_GUIDE_ECHO_ISSUE_CODE`.
- **prewarm:writing-guide local-only guard + prevalence baseline**: the CLI now refuses `NODE_ENV=production` (pinned by test, same idiom as `prewarm:learning-content`), and the dry-run baseline prevalence report is committed at `plans/reports/prevalence-echo-baseline-20260827-220126.json`.
- **Post-deploy phase 3 stays open by design**: prevalence dry-run delta + `--apply` backfill, verification of the two user-reported feedback questions (`6a16a00148e1713b2ca3780c` / `6a16a00148e1713b2ca37804`), a 24–48h `template_echo` monitor on `ai_usage_logs`, and the `GUIDE_SCHEMA_VERSION` bump decision all stay with the user after API live.
- Bump workspace version **0.0.55 → 0.0.56**.

## 2026-08-26

- Released **v0.0.55** to production (ships the develop window since v0.0.54): admin feedback detail dialog + processed-status toggle at `/admin/feedback` (issue #245 / PR #246) — details below.
- Validation: workspace unit 1480/1480 fresh-run (api 1098, web 254, contracts 128), typecheck 5/5, review 0 critical / 3 informational (redundant pending-filter clause, page clamp when `totalPages === 0`, missing toggle-direction component test — all documented, non-blocking). Issue to close on the promote PR: #245. No cache-version bump; no DB migration — existing `feedback` docs gain `status`/`processedAt` on write, legacy docs without `status` read as `pending`.

- **Admin feedback detail + status toggle** (issue #245 / PR #246): the admin feedback inbox now opens a detail dialog per row (full message, context chips, allowContact, created timestamp), exposes a pending/processed toggle (`PATCH /admin/feedback/:id/status`, guarded by AuthGuard + AdminGuard, zod-validated status enum, atomic `findOneAndUpdate` stamping `processedAt`), and adds status filter tabs (pending/processed/all — the pending filter also swallows legacy docs with missing/null status) with list + count sharing one filter object so `total`/`totalPages` always match the rows. `AdminFeedbackItem` contract gains `status` + `processedAt`; new submissions default `status: 'pending'`. Guard wiring is pinned by a behavioral reflect-metadata test on the admin controller.
- Bump workspace version **0.0.54 → 0.0.55**.

## 2026-08-25

- Released **v0.0.54** to production (ships the develop window since v0.0.52): post-grade text rewrite routed through the DeepSeek learning runtime (#240 / PR #241), feedback context with screen + exercise IDs for admin trace (#238 / PR #239), grading & rewrite wait UX overhaul (#242 / PR #243), quota-gate cleanup for post-grade rewrite and grading endpoint (free-for-all access), and a backdrop-blur polish on the grading-in-progress overlay — details below.
- Validation: apps/web unit 251/251 (`pnpm --filter @writebuddy/web test`), apps/web typecheck clean, deploy-workflow safety contract passed (`pnpm run test:deploy-workflow`). No cache-version bump. No DB migration; a new `WaitEvent` collection is provisioned by `ensure-indexes.service.ts` on API boot for the wait-telemetry baseline. Issues to close on the promote PR: #240, #238, #242.

- **Post-grade text rewrite → DeepSeek learning runtime** (issue #240 / PR #241): Task 2 and Task 1 text-only / unverifiable rewrites now resolve `LEARNING_CONTENT_*` (default `deepseek-v4-flash`) via the shared learning completion adapter — official DeepSeek params (`max_tokens`, thinking disabled, string content). Task 1 `verified_visual` rewrites keep OpenAI vision through `resolveVisionRuntime` (`OPENAI_MODEL_TASK1 || OPENAI_MODEL || gpt-5.6-luna`, `OPENAI_VISION_BASE_URL` never inherits `OPENAI_BASE_URL`) — dispatched by `imageUrl` presence. Grading, onboarding, extract, inventory, and watermark stay on the OpenAI runtime. Rewrite cache still ignores model, so cached luna rewrites replay unchanged.
- **Feedback context with admin trace** (issue #238 / PR #239): the Góp ý FAB now collects an optional screen enum and opaque exercise ID pair (submission + question IDs) from the route, persists them alongside the message, and the admin feedback inbox renders context chips + a submission deep-link. No essay or prompt data is persisted. Contract in `packages/contracts/src/feedback-contracts.ts`; client collector in `apps/web/src/app/feedback-context.ts`; admin renderer in `apps/web/src/app/components/feedback-context-cell.tsx`.
- **Grading & rewrite wait UX** (issue #242 / PR #243): the blocking blur overlay is replaced with a phased progress overlay + a results skeleton (`grading-results-skeleton.tsx`, `use-grading-progress-phases.ts`); a rewrite progress panel (`rewrite-progress-panel.tsx`) narrates the post-grade rewrite; full-test Task 1/2 grading runs in parallel; a wait-telemetry baseline (`WaitEvent` schema + `TelemetryController` + `WaitEventThrottleGuard`) collects authenticated `grading` / `rewrite` wait samples for later token-trim decisions. This ship also adds `backdrop-blur-sm` to the grading-in-progress overlay so the underlying essay softens without hiding context.
- **Drop daily quota gate on post-grade rewrite**: `POST /grading/:submissionId/rewrite` no longer shares the 3/day grading bucket — free-tier users no longer hit `429 QUOTA_EXCEEDED` after grading. `AuthGuard` remains; the reservation release path and the unused `providerWorkStarted` helper are removed.
- **Remove `TierAwareQuotaGuard` for free-for-all access**: the tier-aware quota guard is removed from `GradingController` + `ThrottleModule`; grading endpoints keep `AuthGuard` only. Simplifies the throttle module and drops 47 unused lines.
- Bump workspace version **0.0.53 → 0.0.54**.

## 2026-08-22

- Released **v0.0.52** to production (ships the develop window since v0.0.51): Task 1 question image zoomable lightbox (issue #234 / PRs #235 #236) plus touch-gesture fixes from the official-ship review — details below.
- Validation: workspace unit 1410/1410 fresh-run (web 224 incl. 21 lightbox tests, api 1066, contracts 120), typecheck 5/5, review 2 critical / 7 informational (both critical fixed at `5e6b2ab` before the promote; informational documented in `plans/reports/reviewer-2026-08-22-official-ship-v0.0.52.md`). Issue to close on the promote PR: #234. Web-only change: no API surface, no cache-version bump, no DB migration. E2E not run — pure web gesture feature, the lightbox has no existing e2e coverage.

- **Task 1 question image zoomable lightbox** (issue #234): the "Phóng to" dialog of the Task 1 question image in the Writing Guide panel (`apps/web/src/app/components/essay-submission/`) is now a zoomable/pannable lightbox — mouse wheel zoom, ctrl+wheel trackpad pinch, two-finger pinch anchored at the midpoint, double-click/double-tap toggle (2.5x ↔ fit), drag pan clamped to the image bounds, and a +/-/reset toolbar with a zoom-% readout. Toolbar buttons step through browser-style preset zoom stops (100 ↔ 90 ↔ 75 …) so zooming below fit lands on exact familiar percentages. Zoom state is internal and resets on dialog close or image change. No new dependency — Radix Dialog + CSS transform + pointer/wheel/touch handlers; the zoom/pan math is split into pure helpers (`zoom-transform-helpers.ts`) with unit tests (`clampScale`, `nextZoomStep`, `computeZoomOffset`, `clampOffset`).
- **Touch gesture fixes from the official-ship review** (`5e6b2ab`): double-tap zoom-out on touch was unreachable while zoomed (touchstart armed a pan candidate for any touch at scale > 1, killing the tap branch in touchend) — pan candidates now arm only after dragging past the tap slop; and the touch-session flag could stay stale-true when the dialog closed inside its 500ms linger window, silently dropping wheel events after a reopen — the flag now resets in listener cleanup.
- Bump workspace version **0.0.51 → 0.0.52**.

## 2026-08-18

- Released **v0.0.51** to production (ships the develop window since v0.0.50): Task 2 result UI display-suppresses the sentence corrections table (issue #232) — details below.
- Validation: workspace unit 1360/1360 (web 203 incl. the new gate guard at HEAD, contracts 120, api 1037), typecheck 5/5, review 0 critical / 4 informational (guard-gap and comment findings fixed in `e0e9e93`; the rest are the documented admin/shared-view caveat and an accepted idiom note). Issue to close on the promote PR: #232. Web-only change: no API surface, no cache-version bump, no DB migration.

- **Task 2 sentence corrections hidden from result UI** (issue #232): `GradingSentenceCorrectionsSection` in `apps/web/src/app/components/GradingResults.tsx` is gated behind `question?.task !== "task2"` (fail-open — the same idiom as the adjacent `paragraphFeedback` gate): the full-essay rewrite already realizes those sentence rewrites, so the standalone table is redundant noise on Task 2. `sentenceCorrections` data is still generated, persisted, and fed into the rewrite; only its display is suppressed, and unknown/missing question context still renders the table (the only real fail-open case — Task 1 data never carries `sentenceCorrections`). GradingResults is the single render site, so one gate covers all five result surfaces (live results, submission detail, admin detail, shared view, Full Test panels). A source-composition guard in `apps/web/test/grading-results-paragraph-feedback.test.tsx` pins the gate; the pre-existing generic regex guard could not detect its removal. Open product-intent caveat (documented in the PR, not code): the admin view and the cache-less shared view show neither the table nor the rewrite for Task 2, because those surfaces strip or miss `fullEssayRewrite`.
- Bump workspace version **0.0.50 → 0.0.51**.

- Released **v0.0.50** to production (ships the develop window since v0.0.48): writing-guide English leak (issue #225 / PR #227), Task 1 visual inventory (issue #228 / PR #229), and Task 2 sample templates + cohesion (issue #226 / PR #230) — details below.
- Validation: workspace `pnpm test` 1388/1388, typecheck 5/5, review 0 critical / 0 informational. Issues to close on the promote PR: #228 #226. Relates to #225 — phase 3 force-regen of guide `6a156b2648e1713b2ca370c2` stays human after API live. Essay cache key `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` (lazy GET miss; **no** fleet prewarm). `GUIDE_SCHEMA_VERSION` stays `2026-08-16-v1`. No DB migration. Pin `LEARNING_CONTENT_MODEL` on the VPS **before** this image if `/v1/models` is not confirmed — same as v0.0.48, see [deployment-guide](./deployment-guide.md#learning-content-model). Post-deploy human canary: [Sample Essay Framework Rollout](./deployment-guide.md#sample-essay-framework-rollout).

- **Writing-guide English leak** (issue #225 / PR #227): `checkGuideTeacherLanguage` runs on generate validate + admin PATCH only (`validateGeneratedWritingGuide` in `apps/api/src/writing-questions/writing-guide-model-output.ts`). Not parse-on-read — a stale English cache with the current stamp still serves. No `GUIDE_SCHEMA_VERSION` bump. Student chrome labels are Vietnamese (`writing-guide-section-views.tsx`, `writing-guide-task1-section-views.tsx`). After API live, force-regen guide `6a156b2648e1713b2ca370c2` (do not recover a failed force via public GET).
- **Task 2 sample templates + cohesion** (issue #226): public/admin sample essays for Task 2 now select a closed teacher template/role set (`discuss-both`, one-sided/balanced agree-disagree, advantages-disadvantages, problem/cause/two-part, report-generic) and require cohesion functions in the generation prompt. Cache key `IELTS_WRITING_FRAMEWORK_VERSION` = `2026-08-18-v1` (lazy GET miss; no fleet prewarm; `GUIDE_SCHEMA_VERSION` stays `2026-08-16-v1`). Writing-guide prompts, T1 hard limits, and rewrite generation rules are unchanged.
- Bump workspace version **0.0.49 → 0.0.50** (beta to `develop`).
- **Task 1 image-grounded learning content** (issue #228): one luna visual inventory (`OPENAI_MODEL_TASK1` + image bytes) persists on `writing_questions.visualInventory`. Guide, collocations, and sample essay still generate on Flash from inventory text; official DeepSeek stays text-only. Task 1 cache hits require `visualContentHash === inventory.imageContentHash`. Invalid/missing image fails closed. Public GET does not `$unset` sibling caches. Task 2 sample-source hash omits `visualInventoryDigest`. No `GUIDE_SCHEMA_VERSION` / `COLLOCATION_PROMPT_VERSION` / `IELTS_WRITING_FRAMEWORK_VERSION` bump. After deploy, force only the live map `6a156b2648e1713b2ca370c6` plus one published T1 chart and one process.

- Released **v0.0.48** to production (ships the develop window since v0.0.47): admin questions list submitted attempt count (issue #214 / PR #215), dedicated edit page + zero-AI GET/PATCH learning surfaces (issue #216 / PR #217), admin generate/review AI surfaces before publish (issue #196 / PR #219), linked 3-tab regenerate G→C→E (issue #220 / PR #221), and learning-content model isolation on DeepSeek V4 Flash (issue #222 / PR #223) — details below and in the 2026-08-17 notes.
- Validation: workspace `pnpm test` 1330/1330, typecheck 5/5, review 0 critical / 0 informational. Issues to close on the promote PR: #214 #196 #220 #222 (#216 already closed). No cache-version bump; no DB migration. Pin `LEARNING_CONTENT_MODEL` on the VPS **before** this image if `/v1/models` is not confirmed — see [deployment-guide](./deployment-guide.md#learning-content-model).

## 2026-08-17

- **Learning content model isolation** (issue #222): writing guide, collocations, and sample essay now resolve `LEARNING_CONTENT_MODEL` (code default `deepseek-v4-flash`) plus optional dedicated URL/key. Grading / rewrite / onboarding / file-extract stay on `OPENAI_MODEL` / `OPENAI_MODEL_TASK1`. Official `api.deepseek.com` flattens multimodal content, disables thinking, and requires `LEARNING_CONTENT_API_KEY`. Custom gateway keeps Task 1 `image_url` and `max_completion_tokens` only. Cache versions unchanged. Rollback is **SET** `LEARNING_CONTENT_MODEL=gpt-5.6-luna` (do not unset). Pin luna on the VPS before a new image if `/v1/models` is not confirmed.

- Bump workspace version **0.0.47 → 0.0.48** (beta to `develop`).
- **Admin generate / regenerate AI surfaces before publish** (issue #196): draft questions can now pay for writing-guide, collocation, and sample-essay caches from `/admin/questions/$questionId` (`POST /admin/questions/:id/generate-*`). List rows show G/C/E badges from the public spend predicates; publishing a draft that is missing a surface shows a soft warning. GET/PATCH learning surfaces from #216 stay zero-AI. Force-regenerate stays API-only (`?force=true`). Archived questions return 409. Essay generate returns 409 until guide and collocations are current.
- **Admin questions list submitted attempt count** (issue #214 / PR #215): list items carry `submissionCount` — essays whose canonical `questionId` matches the row (`packages/contracts/src/admin-writing-questions-contracts.ts`; filled in `apps/api/src/admin/admin-writing-questions.service.ts`). Opening a question and custom submissions without a question reference never count. Mutation responses stay count-free.
- **Dedicated admin question edit page + zero-AI learning surfaces** (issue #216 / PR #217): pencil navigates to `/admin/questions/$questionId` (`apps/web/src/routes/admin/questions.$questionId.tsx`); create stays in the Dialog. `GET|PATCH /admin/questions/:id/writing-guide|collocations|sample-essay` are parse-only via `AdminQuestionLearningContentService` — zero AI, parser-validated writes, 404 only when absent/unparseable.
- **Linked 3-tab regenerate G→C→E** (issue #220 / PR #221): one section button on the edit page sequentially force-regenerates writing guide → collocations → sample essay through the existing `POST .../generate-*?force=true` routes (`apps/web/src/app/hooks/run-admin-question-regenerate-all-learning-content.ts`). Web-only orchestration; in-flight mutex; resume skips prior 200s. No new API mega-endpoint.

## 2026-08-16

- Released **v0.0.47** to production: parse-on-read gate for stale Task 2 guide/sample caches (issue #210 / PR #212) — details below.

- **Parse-on-read gate for cached guides and samples** (issue #210): a cached writing guide now counts as a hit only when its version stamp matches AND its sections re-parse through the current framework (`isCachedWritingGuideCurrent` / `isFreshGuide` in `apps/api/src/writing-questions/writing-guide-model-output.ts`, enforced at the serve/prewarm call sites in `writing-guide.service.ts` and the learning-content sweep); a hit serves the stored Mongo bytes without persisting. A cached sample essay counts as a hit only when its source hash matches and `normalizeSampleEssaySections` (`apps/api/src/writing-questions/sample-essay-model-output.ts`) still normalizes it — a cached 3-part Task 2 essay now misses and regenerates on demand instead of 503ing before regen (word/sentence floors stay generate-time checks). The legacy Task 2 fallback essay is served only when it still maps through `toResponse`; otherwise the generation error re-surfaces. A fail-fast `unsupported task` check now runs before every AI call, so a doc whose task sits outside the enum can never create a cache the gates would accept — closing a paid regen loop on every GET. No `GUIDE_SCHEMA_VERSION` bump: the gates read the running code, not a new stamp (the contracts doc-comment records this stamp-plus-reparse semantics).
- Validation: 16 new tests, API suite 940 green on the beta ship (full-workspace totals re-verified on the official promote). No contract shape change; no DB migration.

- Released **v0.0.46** to production (ships the develop window since v0.0.45): Task 1 overview convention is now 2–3 qualitative sentences with no specific figures (issue #209 / PR #211) — details below.

- **Task 1 overview goes qualitative** (issue #209): canonical Task 1 generation rules now require a 2–3 sentence overview that names main features (highest/lowest, overall trend, key similarity/difference, map change, process start→end) without quoting figures, percentages, raw quantities, or numeric hedges ("around 54%", "just over 20%"); all numbers belong in the body paragraphs. Enforced fail-closed by a new narrow figure lint (`apps/api/src/ielts-writing-framework/ielts-writing-overview-figure-lint.ts`; years and age-bands allowlisted) wired into the shared structure validator as rule `overview_specific_figures` with the overview sentence band widened from exactly 2 to 2–3 — one gate now covers sample essays, improved-essay rewrites, and repairs (Task 2 rules unchanged). Prompt builders synced: sample-essay hard limits, the Task 1 guide system prompt (`overviewHint` must stay qualitative per `visualType`), and the Task 1 rewrite commitment.
- **Grading coaching does not punish the convention on learners:** Task 1 grading no longer requires numerals in the overview and must not deduct Task Achievement or raise `MISSING_OVERVIEW`/`WEAK_OVERVIEW`/`INCOMPLETE_OVERVIEW` solely because the learner's overview has no digits or keeps figures — the no-figures overview is a teaching convention, not a grading penalty; the no-data anchor still targets missing figures in the body, not a qualitative overview.
- **Task 1 sample GET fails closed on dirty fallbacks** (`apps/api/src/writing-questions/sample-essay.service.ts`): when lazy generation fails for Task 1, a fallback (an older framework entry or the pre-framework legacy essay) is served only when its own overview passes the figure lint; otherwise the original error surfaces as 503. Task 2 keeps the existing legacy fallback unchanged.
- **Cache busts:** `GUIDE_SCHEMA_VERSION` and `IELTS_WRITING_FRAMEWORK_VERSION` both bumped to `2026-08-16-v1` so cached writing guides and sample essays regenerate lazily. Web Task 1 overview teaching placeholder updated in both locales (`apps/web/src/i18n/locales/{en,vi}/submission.json`).
- Validation: 151 surface tests green after the review fix (full API suite 921 green before it), typecheck green, local review request-changes (1 Important — TA deduction on overview figures) fixed. No contract shape change; no DB migration.

- Released **v0.0.45** to production: writing-guide panel labels wrap on iPad narrow 3-column panes (issue #207 / PR #208) — details below.

- **Writing-guide label wrap on narrow iPad panes** (issue #207): guide-pane label + hint pairs stack below a 272px pane width and row out above it via a named container query (`@container/guide` on a full-pane wrapper in `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`; `LabeledHint` in `writing-guide-section-primitives.tsx`), with `break-words` / `flex-wrap` anti-clip locks. iPad Mini/Air/Pro 11 landscape at the narrow 3-column pane stop clipping hint text, desktop rows are unchanged, and the layout contract (`getEssaySubmissionLayout`, 22-56-22 split, min sizes) is untouched — no JS or viewport media query involved.
- Validation: workspace `pnpm test` 4/4 tasks (API 906, web 162 incl. 5 new assertions), typecheck 5/5, review 0 findings; CSS verified by computed-style measurement on the built CSS at 225–301px pane widths (physical iPadOS Safari visual pass still pending). No contract/API/DB change.

- Released **v0.0.44** to production (ships the develop window since v0.0.43): iPad collocation right frame at `lg` (issue #204 / beta PR #205) and committed learning-content prewarm run reports — details below.

- **iPad collocation right frame** (issue #204, beta PR #205): official-question submit now shows the three-column layout (guide | editor | collocations) from the `lg` 1024 breakpoint instead of `xl` 1280. Layout lives in `getEssaySubmissionLayout` (`apps/web/src/app/components/essay-submission/essay-submission-layout.ts`); custom questions still hide the collocation pane. DeviceGuard and the Full Test exam pane are unchanged. `isXl` / `min-width: 1280px` are gone from `EssaySubmission.tsx`.
- **docs(prewarm):** learning-content prewarm run reports added under `plans/reports/` (already on develop).
- Validation: focused layout 12/12; `pnpm test` 1172/1172 (api 906 + web 157 + contracts 109); typecheck 5/5; pre-landing review 0 critical / 0 informational. No contract/API/DB change.

- Released **v0.0.43** to production (ships the develop window since v0.0.42): Task 1 writing guide teacher framework (issue #200 / PR #202), local-only learning-content prewarm CLI, and provider-outage classification in validated generation — details below.

- **Task 1 guide teacher framework** (issue #200): Task 1 guides switched from four `generic` sections to the teacher-scaffold pattern Task 2 already uses — exactly 4 sections keyed by new contract kinds `t1-introduction` / `t1-overview` / `t1-body` ×2 (`packages/contracts/src/writing-question-contracts.ts`), with `t1-overview` carrying a `visualType` enum (`no-change` | `changes-over-time` | `map` | `process`) that drives overview/body strategy per visual family; the web falls back to the generic renderer for unknown kinds, so new kinds stay non-breaking for shipped frontends. `GUIDE_SCHEMA_VERSION` bumped `2026-08-14-v2` → `2026-08-15-v2` so cached guides regenerate lazily. A parser parity gate requires exactly the four scaffold sections in order (body titles compared after trim/case normalize so cosmetic padding never burns a paid repair attempt). Image input is lenient: a present-but-invalid question image downgrades the model call to text-only instead of failing generation (sample essays keep hard-requiring a valid visual).
- **Type-aware versioned collocation cache** (`apps/api/src/writing-questions/collocation.service.ts`): new `COLLOCATION_PROMPT_VERSION = '2026-08-15-v1'` gate — a doc serves from cache only when the stored version matches and the groups still parse; mismatch or legacy shape regenerates lazily with in-flight dedupe (concurrent callers share one paid call and one cache write). A failed regeneration serves the stale set instead of discarding renderable data; prewarm treats serve-stale as a failure whose reason must reach the report. Task 1 collocation prompts pick the vocabulary register from the guide scaffold's `visualType` (chart fallback carries both static-comparison and trend registers), falling back to `question.type` for not-yet-regenerated docs; prompt/type strings are serialized as untrusted data.
- **Sample-essay anchor sync** (`apps/api/src/writing-questions/sample-essay-framework.service.ts` + prompt builder): Task 1 anchoring follows the scaffold kinds (introduction hard limit is now exactly 1 sentence, was 2), an unparseable cached collocation set is dropped so the essay generates without a collocation anchor instead of crashing, and a collocation generation failure no longer kills the essay (a guide failure still does). Guide/collocation anchor payloads are serialized as untrusted data in the prompt.
- **Web guide renderers + sample collocation highlight** (`apps/web`): Task 1 guide sections render as dedicated scaffold views (visualType badge included) with the generic fallback retained for rollout-skew caches; sample-answer mode highlights suggested collocations inside the read-only essay (`<mark>` + Vietnamese-meaning tooltip; single-word phrases filtered because the matcher is substring-based), and guide/collocation queries are invalidated after a fresh essay fetch so highlights never decorate a stale set.
- **Local-only prewarm CLI** (`apps/api`): `pnpm --filter @writebuddy/api prewarm:learning-content [--apply]` sweeps the three cached learning surfaces in dependency order (writing guide → collocations → sample essay) for published questions. Dry-run default inventories without AI calls; `--apply` generates with `--task`, `--essay-version`, `--batch-size`, `--batch-delay-ms` batching, writes timestamped per-question JSON+Markdown tracking reports to `plans/reports/`, and exits non-zero when anything failed/errored. The command refuses `NODE_ENV=production` (point `apps/api/.env` at the dev database), rejects swallowed `--` flag separators instead of silently dry-running, and aborts after 10 consecutive provider errors so a dead endpoint never burns a multi-hour sweep; run only one prewarm at a time — single-kind sweeps `prewarm:writing-guide` / `prewarm:sample-essay-framework` remain.
- **Provider-outage classification**: `ValidatedWritingGenerationError` now carries the triggering `providerError`, so AI usage logs record the provider message (provider failures previously logged an empty reason) and the prewarm sweep classifies provider/infra failures as retryable `error` rows distinct from deterministic `failed` validation outcomes.
- Validation: 1159/1159 tests pass (905 API + 145 web + 109 contracts), typecheck 5/5 green, code review 7/7 acceptance criteria 0 critical. The prewarm CLI's one live apply run aborted by design after 10 consecutive provider errors (provider 503), so no caches were prewarmed this release — lazy on-read generation covers misses. Contract changes additive-only; no DB migration.

- Released **v0.0.42** to production (PR #199, promote develop window): stricter TR/TA grading (issue #197 / PR #198) — details below.

- **Stricter TR/TA grading** (issue #197): the grader now actively detects more Task Achievement / Task Response flaws and caps TA/TR bands on descriptor evidence instead of a single shared cap line.
- **Task 1 taxonomy 17 → 23 codes** (`apps/api/src/ielts-writing-framework/task1-error-taxonomy.ts`): +`MECHANICAL_RECOUNT`, `NO_DATA_SUPPORT`, `WEAK_OVERVIEW`, `INCOMPLETE_OVERVIEW`, `IRRELEVANT_DETAIL`, `FORMAT_INAPPROPRIATE`, with severities derived from a cap-band × scope × descriptor-existence decision table; three legacy anchors re-aligned to the May 2023 canonical wording.
- **Task 2 TR taxonomy + structured enforcement** (new `task2-tr-error-taxonomy.ts` + `TASK2_TR_ERROR_TYPES` in contracts): 8 codes (7 TR classes + `OTHER_TR` escape hatch); `taskResponse` errors on the Task 2 write path must now carry a TR `errorType` + severity (critical/major rewrite rules mirror Task 1), other criteria stay free-text. Final-attempt degrade strips non-conforming `taskResponse` examples and logs a usage error instead of failing the submission (mirrors the script-sanitizer precedent); legacy stored results without `errorType`/`severity` still parse and render (schema optionality unchanged).
- **Canonical descriptors + evidence-keyed caps** (prompt-only): TA/TR descriptor blocks swapped verbatim to the ielts.org May 2023 PDF (CC/LR/GRA untouched, verified by diff); the single "band 6 or below" cap line became an evidence-keyed cap table (verbatim quote + key-areas vs areas-of-detail classification, `NO MATCH` row, over-generalisation never caps below 7), plus a band 6/7 boundary rule and an error-count linking rule (count alone never lowers a band). The "up to 10 errors" count cap (2 places) became a band-tiered norm with a two-way gate ("never fabricate / never omit"); per-task TA/TR sweep checklists cue exhaustive checks.
- **Eval verification harness**: 12 planted-flaw fixtures band 5-8 with FP guards (run-input shape in the baseline file, gate shape with expectations+provenance only in the mirror — coupled by the six hashed core fields, sync-tested), `taskResponseMae` added to the writing-framework regression gate, a shadow-enforcement check replaying the production write path (would-be rejection + degrade rates), and a planted-flaw detection metric (taxonomy-vocabulary recall + FP guards, excluded legacy tags reported explicitly) — both wired into `score:grading-eval` as a companion artifact. Live A/B (operator-run, OPENAI key) is an outstanding checklist; metrics are not marked pass until measured.
- Validation: 836/836 API tests pass, typecheck 5/5 green, Task 2 rewrite prompt snapshot unchanged, code review 0 critical/0 high.

## 2026-08-15

- Released **v0.0.41** to production (ships the develop window since v0.0.39): Task 2 logic analysis anchored to the learner's essay (issue #189 / PR #192), Task 1 improved-essay academic report vocabulary (issue #188 / PR #190), writing guide redesign (issue #191 / PR #193), Task 2 teacher scaffold + batch guide prewarm (issue #185 / PRs #186 and #187), and lazy sample-essay generation. Contract changes are additive-only optional fields; no DB migration.
- **Task 2 logic anchoring:** `logicAnalysis` entries gained optional `essayQuote` (verbatim anchor of at most 18 words copied from the learner's essay; the API drops quotes that are not substrings of the essay, plus degenerate one-letter anchors), `whatChanged`, and `whyClearer` (at most 35 words each) — `packages/contracts/src/grading-contracts.ts`. The web renders the quote as a "Câu trong bài" blockquote above the chain with whatChanged/whyClearer lines (`apps/web/src/app/components/grading-logic-analysis-section.tsx`); stored results without the new fields still parse.
- **Task 1 academic report vocabulary:** prompt-only change in `buildFullEssayRewritePrompt` gated by `isTask1` — collocation selection demands selective academic comparison/report vocabulary with type-aware hints (chart/map/process), and the rewrite body keeps the report register. Task 2 prompt output stays byte-identical, enforced by snapshot-fixture tests.
- **Writing guide redesign:** the Task 2 guide prompt no longer emits collocations (the API parser strips any leftovers after zod parse), adds academic-register rules, and the guide panel bolds the topic sentence + Idea row. `GUIDE_SCHEMA_VERSION` bumped `2026-08-14-v1` → `2026-08-14-v2` so cached guides regenerate lazily; the contract still tolerates the legacy collocation field on cached docs.
- **Task 2 teacher scaffold + versioned guide cache:** `writingGuide` on the question doc is a version-keyed cache (`writingGuide.version` matched against `GUIDE_SCHEMA_VERSION`); mismatch regenerates lazily and in-flight dedupe wraps the AI call + cache write. Operator CLI `pnpm --filter @writebuddy/api prewarm:writing-guide` ships dry-run default with `--apply`, `--task`, and `--batch-size` (p-limit concurrency per batch).
- **Lazy sample-essay generation:** `GET /writing-questions/:id/sample-essay` now generates on first access when the compiled `IELTS_WRITING_FRAMEWORK_VERSION` entry is missing or source-hash-stale: one deduplicated AI run anchored to the question's cached writing guide + collocation suggestions, persisted under that version key; on generation failure the endpoint falls back to the pre-framework legacy essay, otherwise 503. The `sample_essay_framework_config` activation collection/config is removed (old orphan records are ignored, no cleanup shipped); sample prewarm `-- --version <v> [--apply]` is an optional warm-cache tool with no `--activate`/`--rollback`. Rollout details: [deployment-guide](./deployment-guide.md#sample-essay-framework-rollout).

## 2026-08-12

- Released **v0.0.38** to production: restore Logic Analysis visibility for historical Task 2 submissions (PR #179). Post-v0.0.36 grading records store `logicAnalysis` under the new schema (`currentLogic`/`issue`/`shouldWrite` + optional `flawType`), but historical Task 2 documents graded before the redesign have `logicAnalysis: undefined`/`[]` — the section previously rendered nothing, leaving the timeline card looking broken. The section now emits a localized empty-state placeholder ("Phân tích logic không có sẵn cho bài chấm cũ này." / EN counterpart) instead of nothing when the array is missing/empty, so historical Task 2 cards render coherently while post-redesign records keep the full 3-column table. Contract additive-only (no schema change); no DB backfill. Validation: 873/873 tests pass (659 API + 128 web + 86 contracts), typecheck 5/5 green, pre-landing review 0 critical.

## 2026-08-11

- Released **v0.0.37** to production: Task 2 rewrite alignment payload cap to prevent `word_over_max` overload (PR #176). Forwarding all 8 sentence corrections + the full `logicAnalysis` array into the single repair attempt overloaded the 300-word ceiling — production rewrite success was 34.6% on affected accounts, dominated by `word_over_max`. The rewrite prompt builder now caps at 3 sentence corrections (graded/ranked by severity) and 2 reasoning chains (forwarded in paragraph order); the full lists remain stored and rendered in the UI. Also corrected misleading impact-ranking claim in the alignment-block comment and header text. Validation: 873/873 tests pass, typecheck green, 0 critical review issues.

- Released **v0.0.36** to production: Logic Analysis redesign (issue #170 / PR #174), admin watermark removal via GPT Image 2 (issue #163 / PR #164), admin question image upload (issue #161 / PR #165/#166), and dev-to-prod writing-questions migration script (issue #167 / PR #168); Task 2 rewrite reliability follow-ups (#169/#172/#173).
- **Logic Analysis redesign:** Task 2 grading now emits a structured `logicAnalysis` array with an eight-label `flawType` taxonomy (`LOGIC_FLAW_TYPES` in `packages/contracts/src/grading-contracts.ts`), and the web renders a 3-column "Logic hiện tại → Vấn đề → Logic nên viết" table (`apps/web/src/app/components/grading-logic-analysis-section.tsx`). `flawType` is `z.preprocess`-coerced so hallucinated/off-taxonomy labels never reach the UI badge; the field is optional so stored results without it still parse. Contract changes are additive only.
- **Admin watermark removal:** admins can strip YouPass watermarks via OpenAI `gpt-image-2` `images.edit` (`apps/api/src/admin/remove-watermark-via-gpt-image-2.ts`, endpoint `POST /admin/questions/:id/remove-watermark`). Reads `OPENAI_API_KEY` from `process.env` directly (lazy-init; app boots without the key, the endpoint 500s if it is missing).
- **Admin question image upload:** the Image URL text field became a Copy button + direct R2 upload (`POST /admin/questions/upload-image`). Includes a `sourceImageUrl` revert hazard fix and R2 key sanitization. The admin question form is the first admin write path that puts binary assets in R2.
- **Dev-to-prod migration script:** one-shot `apps/api/src/scripts/migrate-writing-questions-dev-to-prod.ts` with `contentHash` upsert, dual-URI guard, host-diff check, dry-run default, and `--apply` gate. Operator-only; never called by app runtime. Run via `pnpm --filter @writebuddy/api migrate:writing-questions-dev-to-prod`.
- **Task 2 rewrite reliability:** rewrite repair mapper recentered on exact structure-issue codes; `paragraphFeedback` is no longer requested, templated, or persisted for Task 2 (historical Task 2 docs that still carry it are hidden by the UI).
- No DB schema changes — all contract changes add optional fields only.
- Validation: 869/869 tests pass (655 API, 128 web, 86 contracts); typecheck 5/5 green. Code review 0 critical.

## 2026-07-28

- Released **v0.0.33** to production: slim API deploy to binary swap only (`/health` + `/version`); migration dry-run, sample-framework prewarm/activate, and feature smokes moved to operator/runbook (issue #103). Runbook now requires pausing auto-deploy during vocabulary migration maintenance.
- Slimmed API deploy to binary swap only: pull exact SHA, confirm DB, rollback-tagged `compose up`, `/health` + `/version`. Removed in-deploy vocabulary migration dry-run, sample-framework `--apply --activate`, and sample/vocabulary feature smokes (those stay operator/runbook).
- Released **v0.0.32** to production: Redis removed from API runtime (payment order-status SSE + leaderboard cache process-local; no `ioredis` / `REDIS_URL`; compose Redis service removed); successful `main` publish auto-deploys that SHA when `PRODUCTION_MONGODB_DB_NAME` is set (`workflow_dispatch` redeploy unchanged).
- Deploy-workflow validator aligned with resolved `RELEASE_IMAGE` output so `test:ci` / auto-deploy gate stays green.
- Validation: 588/588 unit tests pass; `test:deploy-workflow` green after validator sync.
- Patch bump 0.0.32 → 0.0.33.

## 2026-07-27

- Released **v0.0.31** to production: Task 1 error severity taxonomy with enforced rewrite feedback and UI badges (issue #95 / PR #96); grading PDF pipeline removed in favor of server auto-email with submission deep-link (issue #93 / PR #94; requires `WEB_APP_ORIGIN`); admin users list with overall band plus read-only user detail/history (issues #84/#91); teacher framing / rewrite reliability and grading loading/email polish (issue #81 / PRs #82/#87–#90).
- Deploy docs now list `WEB_APP_ORIGIN` in cutover checklists so auto-email cannot silently no-op after PDF removal.
- Validation: 580/580 unit tests pass; typecheck green; pre-landing review 0 critical after deploy-doc fix (8 informational noted).
- Patch bump 0.0.31-beta.3 → 0.0.31.

## 2026-07-24

- Released **v0.0.30** to production: admin `/admin` navigation refactored from header tabs to a dedicated left sidebar (issue #76 / PR #77); `admin-nav.ts` + `admin-sidebar-menu.tsx` own active-state logic and navigation items — student `AppSidebarMenu` unchanged. API phonetic prompt hardening: `vocabulary-prompt-builder.ts` and `grading-rewrite-prompt-builder.ts` now explicitly forbid English respelling (IPA symbols + British preference for IELTS; multi-word phrase rule added to rewrite builder). Auth gating unchanged; no schema/API contract change.
- Validation: 393/393 unit tests pass; typecheck 4/4 green; pre-landing review 0 critical / 4 informational.
- Patch bump 0.0.29 → 0.0.30.

- Released **v0.0.29** to production: word-count warning is under-minimum only (issue #71 / PR #74). New grading no longer attaches an over-length warning; web banner and PDF export hide legacy stored `over` status while the contracts union still accepts historical payloads.
- Validation: 391/391 unit tests pass; typecheck green; pre-landing review 0 critical / 2 informational (banner helper unit test gap; duplicated under-filter in PDF model).
- Patch bump 0.0.28 → 0.0.29.

## 2026-07-23

- Released **v0.0.28** to production: Admin Ops Console (allowlist `AdminGuard`, `/admin` usage/cost dashboard + feedback inbox; issues #66/#67/#68), IELTS writing framework standardization for sample essays and rewrite/feedback alignment with eval gates (issue #69 / PR #70), and a rewrite collocation hard-gate so framework generation always persists exactly 10 essay-matched collocations (avoids permanent cache miss / re-bill loops).
- Validation: 390/390 unit tests pass; deploy-workflow validator pass; build/typecheck 8/8 green; pre-landing review 0 critical after collocation fix (7 informational noted).
- Patch bump 0.0.27 → 0.0.28. Sample-framework prewarm/activate and production deploy remain operator-controlled after merge.

- Added the **v0.0.27** IELTS writing framework implementation: canonical Task 1/2 structure is shared by staged sample generation, fresh rewrites, and grading coaching while official descriptor scoring remains separate.
- Changed public sample-essay GETs to cache-only reads. Operators now inventory/prewarm versioned source-bound entries, apply them to staging, and atomically activate or roll back the active framework without overwriting the legacy cache.
- Updated production rollout ordering so the release image prewarms and activates the sample framework before binary restart, records whether the active pointer changed, conditionally restores it, and refuses binary rollback when framework rollback fails. Cleanup now waits for public active-sample and vocabulary smokes. Task 1 visuals remain restricted by `SAMPLE_ESSAY_IMAGE_HOSTS`, the `R2_PUBLIC_URL` hostname, and the built-in YouPass host.
- Added writing-framework dry-run/live eval and gate entry points, with injection fixtures covering grading as well as sample/rewrite surfaces. Provider-backed evaluation requires `OPENAI_API_KEY`; this changelog update does not record a live eval pass.
- Replaced broken remote visual eval URLs with checked-in synthetic PNG fixtures and safe hydration. Expanded semantic gates to cover Task 1 single-year/static/map/process visuals, two distinct Task 2 ideas, per-idea support, six logic-gap categories, feedback evidence, and rewrite example addition/preservation.
- Bound candidate eval rows to a stamped target-commit baseline artifact, including clean commit/tree and normalized grading case-set provenance; stabilized prompt hashes against per-repeat canaries and fail-closed on matrix/config/finish-reason identity or grading MAE/accuracy/swing regression.
- Fixed sample-framework legacy rollback so stale history cannot be revived, and downgraded Task 1 rewrite source completeness when the published task/type/prompt/visual URL or bounded visual-content digest no longer matches the saved submission.
- Prepared official release candidate **v0.0.26** for issue #63: canonical `phonetic` pronunciation data, one-time cache migration tooling, and advisory disclaimer wording across score/PDF/legal surfaces.
- Hardened rollout ordering: pushes to `main` publish `linux/amd64` images only; production deploy requires a manual full-SHA dispatch, DB confirmation, zero-update/zero-conflict migration preflight, rollback tagging, and health/version/vocabulary smoke checks.
- Validation: 310/310 tests pass; build/typecheck 8/8 green; deploy workflow validator and `actionlint` pass; final review has no blocker.
- Patch bump 0.0.25 → 0.0.26. Production cache migration and deploy remain operator-controlled after merge.

## 2026-07-22

- Released **v0.0.25**: production PDF export now serializes accessible same-origin linked CSS rules and injects them into the html2canvas `onclone` document before capture, fixing the Vite production stylesheet race in the offline grading PDF path (issue #61).
- Validation: 283/283 tests pass; build/typecheck 8/8 green; review summary 0 critical / 1 informational.
- Patch bump 0.0.24 → 0.0.25.

## 2026-07-21

- Released **v0.0.24**: offline PDF export for grading results (HTML print report captured via html2canvas-pro + jspdf), inline export beside share on result pages, Full Test combined export, and capture timeout/flush hardening. Export is hidden on shared/read-only views.
- Enriched Task 1/Task 2 grading and rewrite prompts with concrete feedback guidance and Task 2 improved-essay body framework (issue #54 / PR #55); eval fixtures and guards updated.
- Fixed share dialog action buttons overflowing the popup on narrow widths.
- Added a global "Góp ý" feedback FAB with authenticated API persistence to MongoDB: `userId` is derived server-side from the Clerk token, input is zod-validated at the boundary, and the captured page context is PII-scrubbed (query/hash stripped, truncated to 500 chars). The FAB is non-dismissable while submitting and is hidden during Full Test; full en/vi i18n. Released as v0.0.22.
- Limited improved-essay rewrite UI to one manual retry (React Query `errorUpdateCount` + `retryOnMount: false`), with loading chrome during fetch and terminal error after the second failure.
- Extracted shared grading loading overlay; custom question grading now shows a fixed full-viewport overlay while pending, and double-submit is blocked with a sync guard.
- Added deterministic Task 1/Task 2 word-count warnings, an optional validated 5–7-item strengths summary, and official Full Test overall weighting where Task 2 counts twice Task 1.
- Added client-side Full Test proctoring: fullscreen is requested at start, leaving the active/fullscreen exam state shows up to two warnings, and the third violation force-submits the current drafts. Live drafts and violation count survive reload; a failed forced submission re-arms monitoring.
- Full Test now treats empty or whitespace-only Task 1/Task 2 content as `no_response` per task, skips AI grading and essay persistence for that task, keeps the sibling non-empty task on the normal grading path, shows `Không có bài làm` in the UI, and keeps the 2-credit Full Test quota cost unchanged.
- Workspace unit tests now run through `pnpm test`, and the API deployment workflow runs tests plus build/type checks before publishing the production image.
- Shared pages now let submission owners open and read the current same-origin shared page but prevent self-comments at both API and UI boundaries. Added a dry-run/apply cleanup command and removed the one existing owner self-comment from MongoDB.
- Hardened the release candidate by scrubbing capability tokens from both shared-page and shared-submission API telemetry paths, aggregating comment-write throttling at 10 requests per authenticated user per minute, and restoring Full Test proctor state after failed submission without counting teardown fullscreen events as violations. CI now includes web `.test.tsx` and API grading-eval tests.

## 2026-07-20

- Added authenticated submission sharing: prominent result-page share action plus owner enable/disable from results and submission detail, opaque share tokens in `submission_shares`, and live shared reads of essay/grading data without exposing owner or internal submission IDs.
- Added top-level shared comments (`share_comments`) with a named/anonymous switch, author-only edit/delete, page/limit pagination, and write throttling independent of grading quota.
- Added mobile-friendly `/shared/$shareToken` route outside product device/onboarding guards, cached-only rewrite display for viewers, auth return-url support for `/shared/`, and token hygiene (referrer policy, Sentry scrub, analytics path mask).

## 2026-07-13

- Guaranteed exactly four task-specific paragraphs for newly generated improved essays: Task 1 uses introduction/overview/body 1/body 2 and Task 2 uses introduction/body 1/body 2/conclusion. The internal model payload is validated before joining into the existing `fullEssayRewrite` string, invalid cached structures regenerate, and the web renders four separate paragraphs without headings while preserving legacy valid four-paragraph replay.
- Split generated grading/rewrite validation from public replay contracts: newly generated criterion bands must be integers `4..9`, while saved legacy `.5` criterion records remain readable and unchanged.
- Removed individual half-band instructions from grading and rewrite prompts. Original and upgraded overall bands are derived in backend code from four criteria and rounded to nearest `0.5`; model-provided overall arithmetic is ignored.
- Preserved fresh rewrite upgrades above legacy half-band originals by using the next integer only as a temporary comparison floor, without mutating stored legacy scores.
- Updated grading eval normalization. The 30-case private run completed with 29 successes, Overall MAE 0.72, Within 0.5 at 51.7%, and one schema failure.
- Calibration regressed versus the prior accepted-by-exception run. Production release still requires IELTS teacher or product review; no migration, UI redesign, or dependency was added.
- Restored **Viết lại** beside **Nộp bài khác** on normal grading results while keeping Full Test and saved-submission actions unchanged.
- Published and fallback question revisions return to `/submit/:questionId?revise=true` with prior essay sections; direct standard submissions now retain the fetched question in transient flow state.
- Custom revisions return to `/questions?tab=custom&revise=true` and hydrate task, essay type, prompt, optional Task 1 image, and previous essay text only in revision mode.
- File-based revisions reuse server-extracted text and never restore or persist the raw upload; normal custom-tab visits still start clean.
- Added focused route, Zustand, custom hydration, and result-action tests; web/API tests and workspace build/typecheck stay green.

## 2026-07-09

- Added optional Discord deploy notifications to the API GitHub Actions workflow and documented the `DISCORD_WEBHOOK_URL` secret for success/failure alerts.

## 2026-07-08

- Added a product-only device guard around `/_app` and `/_fullscreen`: phone-sized coarse-pointer devices see an unsupported notice, portrait tablets see a rotate notice, and public landing/auth/legal routes remain reachable.
- Updated grading results to use criterion-colored controlled tabs, select the matching criterion tab from essay highlights and inline error list clicks, briefly flash the active annotation, and use the `lg` split breakpoint for iPad Air landscape.
- Added post-alignment duplicate inline-error cleanup so one essay span appears in only one category/criterion, and malformed legacy criterion values now fall back to uncategorized annotations instead of crashing the result view.
- Changed the grading prompt contract so inline error corrections must be complete contextual sentences, not isolated replacement phrases.
- Extended rewrite responses and saved replay with `upgradedBands`, derived `upgradedOverallBand`, and `wordCount`; stale cached overall values are recalculated from the four upgraded bands.
- Kept legacy cached essay rewrites replayable when metadata backfill generation fails or returns an older payload, avoiding a 500 for valid cached rewrites.
- Put `POST /grading/:submissionId/rewrite` behind the existing tier-aware quota/throttle guard and release reserved quota on rewrite failures.
- Added focused API/web tests for rewrite score metadata, legacy replay, annotation tab selection, product route guard topology, malformed criteria, and cached rewrite display behavior.

## 2026-07-02

- Migrated the canonical API deploy path from GHCR to Docker Hub in the deploy workflow, VPS compose template, and deployment docs while preserving the Caddy loopback-only VPS rollout.
- Changed paragraph feedback cards from collapsible rows to always-visible cards so `Phân tích từng đoạn văn` is open by default.
- Adjusted the grading prompt regression contract to require at least 4 extractable inline error examples when the essay contains enough genuine grammar/vocabulary issues, while still forbidding invented or non-essay quotes.
- Completed the enriched grading response plan: prompt regression coverage now requires sub-criteria keys, straight double-quoted essay evidence for every strength/weakness item, paragraph quote caps, and live smoke verification with 4/4 sub-criteria plus 4 paragraph feedback entries.
- Raised the shared production/eval OpenAI grading timeout to 60s for the calibration path; the timeout-60 private eval completed 60/60 rows with 0 provider/parse/schema failures.
- Recorded the timeout-60 calibration result as a user-accepted continuation exception: high-band MAE and reliability pass, but Overall MAE 0.56, Within 0.5 73.3%, low/mid MAE 0.46, and quote alignment 93.7% still miss automated gates.
- Closed Phase 5 output hardening with Structured Outputs deferred, and opened Phase 6 teacher review using the timeout-60 review packet. No production model switch.
- Completed the grading calibration plan by assuming IELTS teacher approval for Phase 6, with final outcome `accept-prompt-calibration-by-exception`. Production rollout still needs separate release planning.

## 2026-07-01

- Expanded the shared grading contract with optional `subCriteria` score maps on criterion cards and optional top-level `paragraphFeedback` entries.
- Rendered the optional enrichments in the web grader: sub-criteria now appear inside each criterion score card, and grading results show a Vietnamese `Phân tích từng đoạn văn` section only when paragraph feedback exists.
- Persisted optional `paragraphFeedback` into `grading_results` and replayed it from `SubmissionsService.findOne()` so saved submission detail can restore enriched feedback after refresh.
- Added schema/backward-compat coverage in `apps/api/src/grading/grading.service.spec.ts` and a persistence replay regression in `apps/api/src/grading/grading-result-persistence.spec.ts`.
- Updated the grading prompt and token cap so live grading requests optional `subCriteria` and `paragraphFeedback`; added regression coverage for the prompt contract.
- Updated the custom question flow to use one essay textarea with total word count plus a single image/PDF/DOCX upload. Selecting a file hides the textarea; removing it returns to typed input.
- Added `POST /grading/from-file` for multipart custom submissions. The API now accepts one file up to 10 MB, extracts image/PDF text through OpenAI, extracts DOCX with `mammoth`, trims extracted content to 8000 chars, and then reuses the existing grading service.
- Kept typed custom submissions on the existing `POST /grading` JSON path. File extraction or validation failures release reserved quota, raw uploads are not persisted, and the multer memory upload path stays tightly limited with the workspace override pinned to `multer@^2.2.0`.
- Validation stayed green with `pnpm --filter @writebuddy/api test:grading`, `pnpm run typecheck`, `pnpm run build`, `git diff --check`, and final code-reviewer recheck clean.
- Redesigned the Full Test session into an exam-like fullscreen split view: read-only prompt panel on the left, optional Task 1 image preview below the prompt, full-height textarea on the right, live word count, responsive resizable split, Task 1/Task 2 segmented switcher with `aria-pressed`, and a Submit All button.
- Removed the embedded `EssaySubmission` and structured-section editor from the Full Test session only; it now sends trimmed plain essay strings per task, while `POST /grading/full-test` stayed unchanged.
- Added `fullTest.session.essayPlaceholder` to the EN/VI locale files. Validation stayed green with `pnpm run typecheck` and `pnpm run check`; no durable history, billing, or API contract changes.

## 2026-06-30

- Made Full Test random-only in the setup flow: Task 1 and Task 2 now fetch independently, fall back to local questions if either request fails or returns empty, and the old manual task-pair picker is gone.
- Turned `/questions?tab=custom` into the primary custom checker: the tab accepted task/type, prompt text, essay sections, and a browser-only Task 1 prompt image reference/preview, then submitted through the typed-text grading path.
- Kept `/submit/custom` for backward compatibility only, and left handwriting/document source modes disabled as future placeholders with no upload or OCR pipeline behind them.
- Attempted `gpt-4o-mini` grading prompt calibration with production-timeout-aligned evals. Score metrics improved, but the latest candidate missed the quote-alignment gate at 90.8%, so the prompt/runtime candidate was rolled back and the decision is `iterate-prompt`; eval timeout parity remains in the harness.
- Generated the expanded 30-case `gpt-4o-mini --repeat 2` grading baseline report: overall MAE 0.74, within 0.5 at 50.0%, high-band MAE 1.06, low/mid MAE 0.33, and no provider/parse/schema failures.
- Expanded the private grading calibration fixture locally with 10 additional high-band public KeenIELTS scored samples, balanced across Task 1 and Task 2; the fixture now validates at 30 cases with 17 high-band cases, but no prompt/model change has been made.
- Added a private-safe grading calibration audit and dataset summary for the `gpt-4o-mini` grader: high-band cases show MAE 1.21 with 0/7 within 0.5 while low/mid cases remain within 0.5, and prompt calibration remains gated on the expanded `--repeat 2` baseline.
- Added an offline grading eval harness for model/prompt decisions: private-safe eval case schemas, synthetic smoke fixtures, ignored private/output paths, dry-run/provider runner, JSONL output handling, scoring metrics, scrubbed reports, human review template, package scripts, and focused tests. This is harness groundwork only; no production model switch or real A/B decision has happened yet, and private teacher-scored data is still required.
- Standalone `/submit/$questionId` and `/submit/custom` now use a task-based countdown in the submit editor: Task 1 starts at 20:00, Task 2 starts at 40:00, the final 5 minutes switch to destructive warning state, and time-up opens a Radix AlertDialog so users can submit the current draft or continue writing; forced submit bypasses the manual 50-word button threshold but still respects sample-answer mode, and Full Test keeps its shared 60-minute timer hidden.

## 2026-06-29

- Added API Docker deployment pipeline: fixed `@writebuddy` Dockerfile filters, added multi-arch GHCR GitHub Actions deploy workflow with post-deploy health polling, added VPS compose template, and documented VPS setup.
- Fixed inline error quote alignment so new grading results only keep examples extracted from the submitted essay, and saved results with safe ellipsis/punctuation drift can still highlight the original essay text.
- Fixed the Full Test results route so `/full-test/results` renders the results child route instead of leaving the session grading overlay mounted after a completed API response.
- Custom-question submit now shows read-only task/type badges on `/submit/custom`, Back returns to `/questions?tab=custom`, `/questions?tab=custom` activates the custom tab, empty direct `/submit/custom` visits redirect to the custom tab before quota lookup, and the grading payload omits the sentinel `questionId: "custom"` while regular question submissions still send real ids.
- Custom question optional reference image now has a desktop "Paste from clipboard" button backed by the Clipboard API, with coarse-pointer hiding, confirm-before-replace, and browser-side validation/preview only.
- Sample essay mode on the submit page now background-prefetches eligible real questions on mount so a warm cache fills instantly when the toggle is turned on.
- The sample toggle now checks cached data first; warm hits skip the loading spinner, and cold misses still use the existing fetch-and-error fallback path.

## 2026-06-28

- Changed collocation suggestions from plain strings to `{ phrase, meaning }` objects across shared contracts, API generation/cache validation, and web rendering.
- Collocation badges now show Vietnamese meanings under English phrases and copy only the English phrase.
- Collocation cache reads now reject legacy or malformed item shapes before returning them, forcing regeneration instead of serving contract-breaking data.
- Added sample essay mode on the submit page: a model-answer switch lazily fetches/generated cached sectioned sample essays and restores the user draft when toggled off.
- Added shared sample essay contracts and `GET /writing-questions/:id/sample-essay`, backed by MongoDB cache and OpenAI first-generation flow.
- Sample essay generation now logs AI usage as `sample_essay` and validates exact Task 1/Task 2 section ids before caching.
- Added Full Test mode in the web app with a sidebar entry, `/questions?tab=full-test` deep link, and fullscreen `/full-test` / `/full-test/results` routes.
- Full Test persists the chosen pair and timer start in browser storage, and uses a shared 60-minute countdown across both essays.
- The fullscreen session now runs Task 1 and Task 2 writing steps, submits both essays together, and shows a grading overlay while the request is in flight.
- The results screen now shows dual task results, an average band summary, responsive desktop/mobile layouts, and a retry path when Task 2 grading fails after Task 1 succeeds.
- Added shared Full Test grading contracts and `POST /grading/full-test`, which reserves 2 credits atomically through `@QuotaCost(2)`.
- Quota and throttle guards now read quota-cost metadata, release reservations on validation or Task 1 failure, and clamp reservation release at zero.
- Tracking stats recompute now coalesces back-to-back grading completion events.
- Auth return URLs are sanitized and preserve Full Test retry query params through TanStack `navigate({ href })`.
- Hardened grading output generation with tighter feedback length caps, a larger response budget, and invalid-output diagnostics for finish reason, token usage, and response length.
- Full Test partial results now persist the display-safe Task 1 result plus Task 2 error message, and the results screen shows the exact Task 2 retry message after reload.
- Fixed fullscreen submit route rendering when paywall is disabled by skipping quota fetch gating and preserving the original submit return URL during auth redirects.

## 2026-06-07

- Added react-i18next with EN/VI locale support to the web app.
- Default locale is `vi`, persisted in localStorage under key `locale`.
- Language switcher added to AccountMenu dropdown (Globe icon, toggles EN↔VI).
- Created 12 locale JSON files (6 namespaces × 2 locales): common, nav, onboarding, tracking, submission, auth.
- Migrated all UI strings in: sidebar, landing page, onboarding wizard, tracking page, essay submission, grading results, submission history, leaderboard, question selection, quota views, error boundary, renewal banner, profile form, subscription card, user settings.
- IELTS question content, AI grading feedback, and NestJS error messages intentionally kept in English.

## 2026-05-28

- Added TanStack Query to the web app for writing-question reads, writing-guide reads, and grading mutation lifecycle.
- Added a memory-only Zustand writing-flow store for selected question and displayable latest grading result.
- Stripped essay text before storing grading result state in the browser flow store.
- Replaced the app flow context with route-level store actions and mutation handling.
- Preserved local question and writing-guide fallbacks when API requests fail.
- Filtered public writing-question and writing-guide API reads to published records only.
- Updated project docs for the React Query/Zustand state boundary and current NestJS API reality.

## 2026-05-26

- Added an API-local writing-question importer CLI for local JSON files.
- Added dry-run/apply modes, deterministic `contentHash` dedupe, draft-only MongoDB document mapping, and MongoDB index/upsert helpers.
- Added synthetic importer fixtures and focused Node test-runner coverage.
- Added MongoDB env placeholders in `.env.example`.
- Fixed the importer CLI so it loads MongoDB values from root `.env` and `apps/api/.env`.
- Documented importer commands, Atlas boundary, and draft-only safety constraints.

## 2026-05-24

- Hid Submit and Results from the sidebar while keeping `/submit` and `/results` as internal writing-flow routes.
- Redesigned the web app top-level menu from centered tabs to a responsive sidebar shell.
- Added a dedicated sidebar menu component for visible app sections.
- Updated project docs to reflect the sidebar-based app shell.
- Added a question-first writing flow so users choose an IELTS prompt before opening the submit form.
- Shared writing question definitions between the question list and submit form.
- Added TanStack Router file-based routes for Questions, Submit, Results, Progress, Drills, and Plans.
- Replaced app-level tab state with URL-backed section navigation while keeping essay/grading state transient.
- Updated the web Vite setup to generate `routeTree.gen.ts` and enabled `strictNullChecks` for router type support.
- Documented the Node `>=20.19` requirement introduced by the current TanStack Router packages.

## Open Questions

None.
