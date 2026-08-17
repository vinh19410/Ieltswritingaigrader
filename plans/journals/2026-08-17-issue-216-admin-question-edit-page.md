# Issue #216 — Trang sửa câu hỏi riêng cho admin (zero-AI editing)

**Ngày**: 2026-08-17
**Severity**: Medium (feature ship, không có sự cố production — nhưng 2 Critical bắt được ngay trước gate)
**Component**: Admin UI `/admin/questions/$questionId` + question metadata + 3 learning surfaces (writing guide, collocations, sample essay)
**Trạng thái**: Resolved — đã ship beta (`feat/216-admin-question-edit-page` → PR vào `develop`, repo `vinh19410/Ieltswritingaigrader`)

## Đã làm gì (chronological)

1. Worktree riêng `Ieltswritingaigrader-216-admin-question-edit-page`, chạy pipeline vibe.
2. Reuse plan gates của plan cũ thay vì dựng gate mới từ đầu.
3. 4 phase implement qua subagent fullstack-developer.
4. 2 code-reviewer chạy song song → phát hiện 2 Critical + 2 Important + vài minor (copy).
5. Fix toàn bộ → kongming GO ×3 → ship beta.

Tính năng: trang edit riêng cho admin tại `/admin/questions/$questionId`, đọc/sửa zero-AI trên 3 surface do AI sinh (writing guide, collocations, sample essay). Create vẫn giữ dialog. 0 nút generate — admin chỉ sửa, không tái sinh từ trang này.

## Chi tiết kỹ thuật — các quyết định chính

1. **CAS persist cho lazy-generation sample-essay public giờ anchor cả `sourceHash` LẪN `generatedAt`.** Hash-only bị mù một trường hợp chết người: admin sửa CONTENT essay ngay giữa lúc generation đang chạy → sources không đổi → hash không đổi → AI ghi đè lên tay admin một cách âm thầm. Admin sửa content sẽ bump `generatedAt` → CAS từ chối AI overwrite. Đã verify admin PATCH path tách biệt hoàn toàn, không chặn nhầm.
2. **No-op PATCH detection so parsed-vs-parsed** (strip legacy `body.collocations` trước khi so). So raw-vs-raw sẽ restamp `generatedAt` khi save y hệt nội dung — mà restamp thì flip essay source-hash digest. So sau khi parse thì save không đổi không bao giờ đụng timestamp.
3. **Nút re-anchor essay**: `$set` chỉ `sourceHash` + `updatedAt`, bỏ qua word floors, giữ nguyên `generatedAt` — vì re-anchor là "tin lại nguồn", không phải "sinh lại".
4. **Tabs forceMounted** để draft trong editor sống sót khi chuyển tab (Radix hidden attr mặc định unmount-state).
5. **Metadata save fail thì giữ dirty flags + manual-upload watermark gate** (error path rethrow thay vì nuốt lỗi rồi reset state).

## Sự thật phũ phàng

Critical số 1 không phải mình tìm ra — reviewer tìm ra. Nghĩa là bản implement đầu đã có sẵn một cửa sổ mất dữ liệu im lặng: admin sửa essay giữa chừng, AI ghi đè, không ai biết. Điều duy nhất cứu được là pipeline có 2 reviewer song song trước gate. Nếu chỉ có 1 reviewer hoặc skip review vì "chỉ là trang admin edit", lỗi này lên beta và mình sẽ không bao giờ biết cho đến khi một admin mất công sửa essay bị AI xoá. Đây là loại bug không crash, không log, không ai phàn nàn — nó chỉ im lặng ăn content.

## Review findings đã fix

- 2 Critical: CAS content-edit gap (trên); failed-save reset state (mất dirty flags).
- 2 Important: tab draft loss (forceMounted fix); thiếu invalidation query khi save lỗi.
- Minor: copy.

## Verify

- Contracts 120/120, API 982/982, web 186/186, typecheck sạch.
- Grep gates rỗng: không affordance generate nào trên trang admin, không fetch public API trong admin.

## Docs

- `docs/system-architecture.md` đã cập nhật theo thực tế ship.
- Plan 260815 amended: bỏ dialog edit, giữ badges + publish warning.

## Bài học

**Single-anchor CAS có thể âm thầm không đủ khi anchor được derive từ một subset của mutable state.** `sourceHash` cover "AI đọc gì" (sources) nhưng không cover "human viết gì" (content). Bài học rút ra: khi CAS bảo vệ ghi đè của machine lên sản phẩm có thể bị human sửa, pair hash với một monotonic stamp (`generatedAt`) mà **mọi** human write buộc phải bump. Hash nói "input đổi chưa", stamp nói "tay người đụng vào chưa" — hai câu hỏi khác nhau, cần hai anchor.

Bài học phụ: so no-op phải so sau parse + strip legacy field, không so raw payload; và giữ forceMounted cho mọi tab chứa editor state không persist.

## Next Steps

- Theo dõi beta: confirm không có ticket nào về AI ghi đè essay admin đã sửa (CAS mới chỉ được verify bằng test, chưa gặp traffic thật).
- Nếu thấy cần, thêm telemetry log khi CAS từ chối overwrite để biết cơ chế có đang hoạt động trong thực tế hay không.
