# Ship chính thức v0.0.35 — Results Page v2 High-Fidelity Dashboard

**Date**: 2026-08-04 20:00
**Severity**: Low
**Component**: Web — Results Page (dashboard hiển thị kết quả chấm bài)
**Status**: Resolved

## What Happened

Ship `develop` → `main` bản chính thức v0.0.35 qua pipeline ak-ship. Nội dung: redesign toàn diện Results Page v2 (issue #127, PR #128 trước đó) — chuyển sang full-page embedded kèm nút back, sticky summary header, hiển thị song song essay đã annotate với tab tiêu chí, layout two-up cho question prompt + strengths summary, hero bars cho từng tiêu chí, và fix overflow trên mobile. Quy mô: 13 commit, 36 file, +2859/-182 dòng.

Verify trước khi merge: `pnpm test` 625/625 pass (contracts 77, web 118, api 430), typecheck sạch. Review code: 0 critical, 5 informational — không có gì chặn ship.

## The Brutal Truth

Đây là một ship "sạch" hiếm có — không lỗi test, không lỗi type, review chỉ ra vài điểm nhỏ chứ không phải bug. Cảm giác nhẹ nhõm vì phần review UI/UX lớn thế này (36 file, gần 3000 dòng thêm) mà không phát sinh regression. Nhưng đừng chủ quan: 5 điểm informational là nợ kỹ thuật thật, chỉ là chưa đủ nghiêm trọng để chặn release — không có nghĩa là bỏ qua mãi.

## Technical Details

Review tìm ra 5 vấn đề informational, đáng chú ý:

1. Text "Quay lại" hardcode trong nút back, bỏ qua cơ chế i18n hiện có — vi phạm pattern chuẩn dù codebase đã có nhiều label VI hardcode tương tự nên không phải ngoại lệ đơn độc.
2. `router.history.back()` sẽ no-op khi trang được mở trực tiếp từ share link (không có history entry để back về) — cần fallback route rõ ràng, hiện chưa có.
3. Export `STICKY_HEADER_HEIGHT_PX` không được dùng ở đâu, kèm doc-comment sai (mô tả không khớp thực tế) — code chết cần dọn.
4. Nhánh page/embedded variant chưa có test riêng cho từng biến thể.
5. Security: đã audit gatedSubmissionId derivation và re-guard `!readOnly` — cơ chế share/authz được siết chặt thêm, không có XSS/dangerouslySetInnerHTML, không có null-deref.

## What We Tried

- Quyết định skip version bump: 0.0.35 đã được set sẵn trên cả hai branch và đã ghi nhận là version của release này — bump thêm sẽ gây conflict version giả.
- Quyết định skip changelog: repo không có file CHANGELOG, không tạo mới ngoài phạm vi yêu cầu.
- Quyết định skip cập nhật docs: `codebase-summary.md` và roadmap đã được refresh cho 0.0.35 trong một batch trước đó, không cần lặp lại.

## Root Cause Analysis

Không phải sự cố — đây là ship thành công. Nhưng root cause của 5 điểm informational là pattern hardcode VI label đã tồn tại từ trước trong codebase (không có i18n layer thống nhất), và thiếu quy ước fallback route khi entry point là share link trực tiếp (thiết kế ban đầu giả định user luôn có history để back).

## Lessons Learned

- Ship sạch không có nghĩa là hết nợ kỹ thuật — 5 điểm informational cần được đưa vào backlog, đặc biệt điểm #2 (`router.history.back()` no-op trên share link) vì đó là bug UX thật sẽ gặp trong production khi user mở link chia sẻ trực tiếp.
- Việc quyết định skip version bump/changelog/docs dựa trên xác minh thực tế (đã set sẵn, đã refresh trong batch trước) đúng theo nguyên tắc "Verified Decisions" — không đảo ngược quyết định đã kiểm chứng chỉ vì lo ngại trừu tượng.

## Next Steps

- Backlog: thêm fallback route cho nút back khi không có history (owner: dev tiếp theo làm việc trên Results Page).
- Backlog: dọn export `STICKY_HEADER_HEIGHT_PX` chết và sửa doc-comment sai.
- Backlog: cân nhắc thêm test riêng cho nhánh page/embedded variant nếu logic này còn mở rộng thêm.
- Theo dõi issue #127: đóng nếu acceptance criteria đã đạt sau merge vào `main`.

Status: DONE
Summary: Ship v0.0.35 develop→main cho Results Page v2 dashboard thành công với 625/625 test pass và 0 critical review finding, để lại 5 nợ kỹ thuật informational (hardcode i18n, back-button no-op trên share link, dead export) cho backlog.
