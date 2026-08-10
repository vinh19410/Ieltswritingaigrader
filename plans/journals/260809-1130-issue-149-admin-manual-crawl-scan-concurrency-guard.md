# Issue #149 — Nút quét thủ công crawl + concurrency guard cho admin

**Date**: 2026-08-09 11:30
**Severity**: Low
**Component**: API/Admin — CrawlWritingQuestionsService, Web — /admin/questions
**Status**: Resolved

## What Happened

Ship issue #149 qua PR #150, merge vào `develop` (merge commit `a6114e9b`), issue đã đóng. Tính năng: nút "Quét thủ công" tại `/admin/questions` cho phép admin kích hoạt crawl YouPass on-demand, thay vì chỉ chờ cron tuần. Ba lối vào (cron, manual, CLI) đều đi qua một `CrawlWritingQuestionsService.runCrawl` chung, được bảo vệ bằng mutex in-process: nếu đang chạy thì reject bằng `ConcurrentCrawlError` trước khi ghi bất kỳ dòng nào vào `crawl_runs`, lock được release trong `finally`. `buildImportConfig` được dời vào trong khối `try` để không thể làm kẹt lock nếu nó throw trước khi acquire xong logic bảo vệ.

API: `POST /admin/questions/crawl` fire-and-forget trả `202`/`409`; `GET crawl-status` để poll; status DTO che hash orphan và sanitize error message trước khi trả về client; `triggeredBy` được audit cho cả trường hợp success và failed. `buildSummary` được refactor từ 7 positional argument sang options-object. Thêm index `{finishedAt: -1}` trên `crawl_runs`. Web: nút trigger + poll + banner lastRun + invalidate list khi `finishedAt` thay đổi (không phải khi crawl bắt đầu chạy).

Verify: typecheck 5/5, build 4/4, API test 511/511 pass. CI không chạy trên merge vào `develop` — đúng thiết kế vì deploy workflow của repo chỉ trigger trên push vào `main`.

## The Brutal Truth

Đây là một trong những ship hiếm hoi mà phần "đau" xảy ra đúng lúc, đúng chỗ — trước khi code tồn tại, không phải sau khi nó vỡ trong prod. Reuse plan đã validate sẵn (0 failure) đáng lẽ đủ để bắt đầu code ngay, nhưng chạy thêm bước red-team với 3 reviewer hostile trước khi implement đã lật ra ít nhất một lỗi thật sự nguy hiểm: `buildImportConfig` nằm ngoài khối `try` của mutex. Nếu build config throw (network, config sai, whatever) trước khi lock được acquire xong flow bảo vệ đúng cách, lock có thể bị strand — nghĩa là một mutex "an toàn" trên giấy sẽ tự khóa chết chính nó khi gặp input xấu, và admin sẽ không thể trigger crawl lại được nữa cho đến khi restart process. Đó chính xác là loại bug chỉ lộ ra lúc 2h sáng khi crawl job đầu tiên fail vì lý do ngớ ngẩn nào đó (DNS timeout, config env thiếu) và tất cả job sau đó bị kẹt vô thời hạn.

## Technical Details

Red-team surface 4 vấn đề cụ thể, tất cả được fold vào plan trước khi viết dòng code nào:

- **H1** — mutex try-boundary: `buildImportConfig` ở ngoài `try` → có thể strand lock. Fix: dời vào trong `try`.
- **H2** — `buildSummary` nhận 7 positional argument, một cái footgun sắp-đến khi thêm/xoá tham số sẽ âm thầm đổi thứ tự mà TypeScript không bắt được nếu kiểu trùng nhau (nhiều `number`/`string` liên tiếp). Fix: options-object.
- **M2/M3** — status DTO rò rỉ hash orphan và raw error message ra client — không phải lỗ hổng nghiêm trọng (đây là admin-only endpoint) nhưng vẫn là leak thông tin nội bộ không cần thiết. Fix: sanitize trước khi serialize.
- **M1** — list không refresh nếu crawl chạy quá nhanh và cạnh "đang chạy" bị miss bởi poll interval. Fix: invalidate theo `finishedAt` thay đổi, không theo trạng thái running.
- **M4** — thiếu index trên `crawl_runs.finishedAt` cho query sort mới. Fix: thêm `{finishedAt: -1}`.

Code-review sau khi implement: verdict approve, chỉ 2 fix UI nhỏ.

## What We Tried

- Không viết code trước khi red-team plan — quyết định chủ động dựa theo skill-workflow-routing (`[plan] -> [implement]` với red-team gate ở giữa khi plan đã accepted nhưng risk cao vì đụng concurrency).
- Không tạo migration riêng cho index `crawl_runs` — thêm trực tiếp trong cùng service init, theo pattern index hiện có trong repo.
- Không tách CLI/cron/manual thành 3 code path riêng — hợp nhất về `runCrawl` chung ngay từ đầu để mutex chỉ cần bảo vệ một điểm vào, tránh race giữa cron và manual trigger cùng lúc.

## Root Cause Analysis

Không có sự cố ở đây — nhưng đáng ghi lại root cause của cái H1 gần-suýt-là-bug: thiết kế "khoá trước, làm việc sau" rất dễ viết sai thứ tự khi phần "chuẩn bị data" (buildImportConfig) bị coi là phần rẻ, không cần bảo vệ, nên bị viết trước lệnh acquire lock trong bản plan đầu tiên. Bất kỳ side-effect có thể throw nào xảy ra giữa "acquire" và "try" là một cái bẫy kinh điển của mutex pattern — nó không lộ ra khi test happy-path, chỉ lộ ra khi input đầu vào (network, config) hư.

## Lessons Learned

- Red-team-on-plan (3 reviewer hostile trước khi code) rẻ hơn rất nhiều so với bắt lỗi tương tự ở code review hoặc production — H1 (mutex strand) và H2 (7-positional-arg) đều là loại lỗi rất dễ lướt qua trong review thông thường vì code "nhìn đúng", chỉ lộ ra khi cố tình hỏi "input xấu thì sao?" và "sắp xếp lại tham số thì sao?".
- Khi thiết kế mutex/lock pattern, luôn hỏi: side-effect nào có thể throw nằm giữa acquire và release, và nó có nằm trong `try`/`finally` không? Đây nên là checklist item mặc định cho mọi concurrency guard mới, không chỉ riêng crawl.
- Hàm với ≥4 positional argument cùng kiểu nguyên thủy (string/number) là ứng viên mặc định cho options-object — không cần đợi đến 7 tham số mới nhận ra.

## Next Steps

- Không có backlog nợ kỹ thuật mới phát sinh từ ship này — mọi finding từ red-team đã được fix trước merge.
- Theo dõi issue #149: đã đóng, không cần hành động thêm.
- Cân nhắc áp dụng checklist "side-effect trong try/finally" cho các concurrency guard tương tự nếu repo thêm job nền khác trong tương lai (owner: dev phụ trách crawl/scheduler tiếp theo).

Status: DONE
Summary: Ship issue #149 (nút quét thủ công crawl + mutex concurrency guard) qua PR #150 vào `develop`, 511/511 API test pass; red-team plan trước khi code bắt được lỗi mutex try-boundary (H1) và positional-arg footgun (H2) trước khi chúng thành bug thật.
