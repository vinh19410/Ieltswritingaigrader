---
date: "2026-07-21"
session: "official develop to main ship"
status: "ready-to-merge"
---

# Nhật ký: 2026-07-21 — Ship chính thức develop → main

## Context

Phiên này chuẩn bị merge chính thức `develop` (`8369f9f`) vào `main` (`d7e2eaa`). Mục tiêu: đưa chuỗi tính năng chia sẻ, chấm bài và Full Test từ develop lên main, đồng thời giữ nguyên các thay đổi integer band, bài cải thiện bốn đoạn và luồng viết lại đã có trên main.

Đây chỉ là bản ghi lịch sử. Nguồn quyết định hiện hành: [system architecture](../../docs/system-architecture.md), [codebase summary](../../docs/codebase-summary.md), và [project changelog](../../docs/project-changelog.md).

## What Happened

1. Develop bổ sung chia sẻ bài có xác thực và bình luận: owner bật/tắt link, viewer đọc qua token mờ, bình luận public/anonymous, author-only edit/delete, phân trang/throttle và vệ sinh URL/analytics. Owner vẫn mở được trang share nhưng bị chặn tự bình luận ở cả API lẫn UI; cleanup dry-run/apply xử lý dữ liệu cũ.
2. Contract/spec IELTS được khép gap: `wordCount` chấp nhận `0`, warning thiếu/thừa từ được tính ở backend và hiển thị trên web, `strengthsSummary` 5–7 ý được validate/sanitize, Overall Full Test dùng trọng số Task 2 x2.
3. Full Test thêm proctoring phía client: yêu cầu fullscreen khi bắt đầu, gộp chuỗi visibility/focus/fullscreen thành một vi phạm, cảnh báo hai lần rồi force-submit, lưu draft + violation count qua reload, ẩn Back khi phiên thi hoạt động, và re-arm nếu force-submit thất bại.
4. Full Test xử lý riêng bài trống/whitespace thành `no_response`: không gọi AI, không persist essay của task đó, task còn lại vẫn chấm bình thường, UI hiển thị “Không có bài làm”, quota Full Test vẫn 2 credit.
5. UI bài cải thiện chỉ cho một lần retry thủ công, tắt refetch tự động khi remount/focus/reconnect và khóa double-click retry. Custom grading dùng loading overlay toàn viewport, đồng thời khóa double-submit.
6. Main mang vào ba khối đã phát hành trước: criterion mới sinh là integer `4..9` nhưng replay legacy `.5` vẫn hợp lệ; Overall do backend tính và làm tròn `0.5`; bài cải thiện mới phải đúng bốn đoạn theo task; nút **Viết lại** và revision prefill cho standard/custom được phục hồi.
7. Merge conflict được giải quyết tại grading service, shared grading contracts, kết quả/rewrite UI, custom question route, package manifests và ba docs hiện hành. Kết quả giữ cả invariant từ main lẫn tính năng từ develop; `git ls-files -u` rỗng và `git diff --cached --check` pass.
8. Pre-landing review chặn ba lỗi: token API share chưa được scrub khỏi Sentry breadcrumb, comment throttle dùng proxy IP, và proctor có thể mất hoặc cộng sai violation sau submit lỗi. Các lỗi được sửa tại nguồn với regression tests; hai test runner cũng được mở rộng để chạy `.test.tsx` và grading-evals.

## Verification

- Test: `234/234` pass khi chạy `TURBO_FORCE=true pnpm run test:ci`.
- Workspace build/typecheck: `8/8` Turbo tasks pass.
- Merge index không còn unmerged entry.
- Staged/unstaged diff check pass.
- Final pre-landing review: `0 critical`, `0 informational`.

## Reflection

Khó nhất là conflict nằm đúng shared contracts, grading service và results UI — nơi hai nhánh đều thay đổi hành vi thật. Việc đối chiếu theo invariant giúp tránh chọn nguyên một phía: generated output nghiêm ngặt hơn, replay legacy vẫn tương thích; Full Test có proctor/no-response nhưng vẫn giữ scoring và rewrite contract từ main.

## Decisions Made

| Quyết định | Nguồn hiện hành | Ảnh hưởng ship |
|---|---|---|
| Generated score, legacy replay và cấu trúc rewrite giữ hai boundary riêng | [System architecture](../../docs/system-architecture.md) | Không phá dữ liệu cũ khi siết output mới |
| Chia sẻ, comment, owner guard và Full Test behavior theo runtime hiện tại | [Codebase summary](../../docs/codebase-summary.md) | Merge giữ đúng route, collection và module owner |
| Lịch sử thay đổi user-visible theo ngày phát hành | [Project changelog](../../docs/project-changelog.md) | Journal không trở thành product authority thứ hai |

## Next Steps

- Hoàn tất merge commit `develop` → `main` và chạy quy trình publish/deploy hiện hành.
- Sau ship, nếu hành vi sản phẩm đổi tiếp, cập nhật docs owner phía trên; không sửa journal này thành spec.
- AgentWiki publish/share: skipped, ngoài phạm vi phiên ship local này.

## Unresolved Questions

None.
