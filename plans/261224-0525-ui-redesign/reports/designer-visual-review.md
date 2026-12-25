# Rà soát hình ảnh độc lập trước Staging

- Người rà: UI/UX Designer (WriteBuddy), 2026-12-24
- Ảnh: 61 tấm ghép trong `writebuddy-redesign-prototype/screens/qa`, chụp từ app thật với dữ liệu giả ở commit 6e63237
- Chuẩn so sánh: `design-spec.md`. Tôi xem hết ảnh trước, rồi mới đọc `qa-visual.md`

## 1. Kết luận

**Về hình ảnh: được lên Staging. Không thấy lỗi nào phải chặn.**

| Kết luận | Số màn |
|---|---|
| ĐẠT | 48 |
| CẦN SỬA (chỉ gồm lỗi mức "nên sửa") | 12 |
| CHƯA KẾT LUẬN ĐƯỢC | 1 |

Cách xếp: màn có ít nhất một lỗi "nên sửa" là CẦN SỬA; màn chỉ có lỗi nhỏ vẫn ĐẠT. "ĐẠT" chỉ nói về phần nhìn thấy trong ảnh.

Rủi ro ngoài hình ảnh: `qa-visual.md` ghi rằng ở phòng viết, xoay iPad ngang sang dọc rồi về ngang làm **mất hết bài đang gõ**. Ảnh tĩnh không cho thấy việc này và tôi không tự kiểm. Đây là lỗi mất dữ liệu, tôi đề nghị sửa trước khi mời người dùng thử trên iPad.

## 2. Lỗi cần xử lý

### Chặn Staging

Không có.

### Nên sửa

| Mã | Ảnh | Vị trí | Lỗi | Hướng sửa |
|---|---|---|---|---|
| S1 | results-task1, results-task2, submission-task1, submission-task2-errors, shared-result | iPad, khung "Bài viết có chú thích" | Bài bị cắt giữa đoạn ở mép dưới khung, không có dấu hiệu còn cuộn được. Dễ tưởng bài bị thiếu | Thêm dải mờ ở mép dưới khi còn nội dung, hoặc cho khung cao theo bài ở cỡ iPad |
| S2 | Như S1 | iPad, ô tiêu chí con trong "Nhận xét theo tiêu chí" | Ô quá hẹp, nhãn gãy dòng xấu ("Bám sát đề / bài", "Độ sâu của / ý") | Dưới 1280 xếp ô thành 1 cột như trên điện thoại |
| S3 | account-menu | Điện thoại và iPad, các dòng trong menu tài khoản | Dòng cao khoảng 32px, "Sáng / Tối / Theo máy" sát nhau; spec yêu cầu 44px. `ui/dropdown-menu.tsx` dùng `py-1.5`, không có phần nới cho cảm ứng | Thêm `pointer-coarse:min-h-11` cho dòng menu thường, dòng chọn và dòng đánh dấu |
| S4 | sign-up | Dòng đồng ý trên nút "Tạo tài khoản" | "Điều khoản dịch vụ" và "Chính sách bảo mật" là chữ thường, không bấm đọc được (`custom-sign-up-form.tsx:244-249`). Câu chữ giống bản develop cũ | Đổi hai cụm thành liên kết tới `/terms` và `/privacy`, mở tab mới để không mất dữ liệu đang điền |
| S5 | full-test-proctor | Hộp cảnh báo rời màn hình | "Còn 2 lần cảnh báo" không nói rõ lần nào bị tự nộp bài | "Sau 2 lần cảnh báo nữa, lần rời tiếp theo hệ thống tự nộp bài" (chỉnh theo đúng luật đếm) |
| S6 | page-error | Dưới câu báo lỗi | Lộ lỗi kỹ thuật "Cannot read properties of null (reading 'userId')" | Bỏ dòng này. Fullstack Dev đã sửa trong worktree, chưa commit lúc tôi xem; cần chụp lại |
| S7 | terms | Mục giới hạn sử dụng | Ghi 10 lượt chấm mỗi ngày, trang gói ghi 3. Đã có từ trước trên develop | Chủ sản phẩm chốt con số, rồi sửa một nơi |
| S8 | privacy | Mục chia sẻ dữ liệu và mục 6 | Ghi "không chia sẻ dữ liệu với bên thứ ba" nhưng mục 6 ghi bài viết được gửi đến OpenAI | Chủ sản phẩm duyệt lại câu, ví dụ nêu ngoại lệ là bên xử lý chấm bài |
| S9 | admin-questions | Cột trạng thái và các cột bên phải | Chữ trong ô chọn bị cắt ("Active (chưa archive"), cột "Updated" bị cắt ngay ở 1440, iPad mất thêm cột | Rút nhãn thành "Đang dùng", nới ô chọn, ẩn cột phụ ở iPad |

### Nhỏ

| Mã | Ảnh | Vị trí và lỗi | Hướng sửa |
|---|---|---|---|
| M1 | landing | iPad: số cột khác spec | Giữ và cập nhật spec, hoặc sửa theo spec |
| M2 | questions-custom | Bản tối: lựa chọn "Task 1" và viền ô thả ảnh khó thấy | Tăng đậm nền chọn, dùng viền `--input` |
| M3 | questions-full-test-confirm | Nút "Random lại" lẫn tiếng Anh | "Đổi đề khác" |
| M4 | writing-task1, writing-task2-draft | Gọi lẫn "Body" và "Thân bài" | Thống nhất "Thân bài" |
| M5 | writing-task1, writing-task2-draft | Cột đề và dàn ý hẹp, chữ gãy nhiều dòng; trên iPad câu "Bấm vào một cụm từ để sao chép." sát mép khung | Nới bề rộng mặc định của cột, cho câu này xuống dòng |
| M6 | writing-sample | Chân trang vẫn báo "Còn thiếu 97 từ" khi xem bài mẫu | Ẩn ở chế độ bài mẫu |
| M7 | writing-grading | Nút giãn rộng khi đang chấm; "Quay lại" vẫn sáng | Giữ bề rộng nút, chữ "Đang chấm…" |
| M8 | full-test-proctor | Tiêu đề viết hoa toàn bộ | Viết hoa đầu câu |
| M9 | full-test-results | Nhãn "Trung bình" | "Band chung" |
| M10 | results-*, submission-*, shared-result | Mở sẵn TR trong khi tiêu chí thấp nhất là GRA; dãy "Tổng quan / Lỗi / Bài viết lại" không đánh dấu mục đang xem | Mở sẵn tiêu chí thấp nhất, thêm trạng thái đang xem |
| M11 | results-*, submission-task2-logic | Nhãn tiếng Anh như "Missing Consequence", "(Logical Flaw)" | Dịch nhãn |
| M12 | results-task1, submission-task1 | Task 1 ghi "Task Response"; tên đề bị cắt trên iPad | "Task Achievement"; cho tên đề xuống 2 dòng |
| M13 | submission-task2-* | Khe nhỏ dưới thanh dính trên iPad và mép thẻ lộ dưới thanh trên của điện thoại khi cuộn | Chỉnh lại khoảng dính và khoảng dừng cuộn |
| M14 | shared-result | "Quay lại" với khách mở thẳng từ liên kết | Ẩn, hoặc đổi thành "Về trang chủ" |
| M15 | tracking | "Bài gần đây" có 7 dòng, spec ghi 5; ô số liệu hiện band gần nhất thay cho band trung bình | Theo spec hoặc cập nhật spec |
| M16 | history, tracking | Điện thoại: số từ rơi một mình xuống dòng | Không cho cụm này ngắt riêng |
| M17 | profile | Nút chữ "Hủy gói" lệch vào trong so với các dòng khác | Căn thẳng lề trái |
| M18 | plans | Thẻ Miễn phí có khoảng trống lớn phía dưới; nhãn tiết kiệm rớt dòng trên điện thoại | Thêm trạng thái "Gói hiện tại", rút ngắn nhãn |
| M19 | checkout-paid | Có hình mèo, spec 2.6 không dùng mèo ở thanh toán; nút "Về trang chủ" khác chỗ khác ghi "Về kho đề" | Dùng biểu tượng dấu kiểm, thống nhất chữ nút |
| M20 | reset-password | Ô xác nhận thiếu chữ gợi ý và nút hiện mật khẩu, khác màn đăng ký | Làm giống màn đăng ký |
| M21 | google-return-failed | Hành động duy nhất là liên kết chữ, dễ bỏ qua | Đổi thành nút chính |
| M22 | onboarding-3-entry-test | "Nộp bài kiểm tra" trông bấm được khi mới 38/150 từ | Làm mờ nút hoặc nêu lý do khi bấm |
| M23 | onboarding-5-done | Bước cuối vẫn có "Bỏ qua" | Ẩn ở bước cuối |
| M24 | admin-overview, admin-users, admin-questions, admin-feedback | Điện thoại: bảng cuộn ngang, cột bị cắt, không có gợi ý; cột tin nhắn chỉ rộng khoảng 2 chữ | Dải mờ ở mép phải, hoặc danh sách thẻ |
| M25 | admin-question-edit | Lẫn tiếng Việt và tiếng Anh | Dịch dần; chỉ nội bộ thấy |

## 3. Bảng 61 màn

### Trang chủ, kho đề

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| landing | ĐẠT | M1. iPad giữ 2 cột ở khung đầu và 4 cột tính năng, spec ghi 1 và 2; nhìn vẫn thoáng |
| questions-task1 | ĐẠT | Điện thoại hiện "Bắt đầu viết" là lỗi do cách chụp, không phải lỗi app (mục 4) |
| questions-task2 | ĐẠT | Như trên; ảnh iPad dọc hiện đúng "Xem đề" |
| questions-full-test | ĐẠT | Desktop, iPad đạt. Câu "Mở trên iPad ngang hoặc máy tính" trên điện thoại chưa thấy trong ảnh, mới thấy trong code |
| questions-custom | ĐẠT | M2. Nút gửi trên điện thoại bị cắt, chưa kết luận được |
| questions-full-test-confirm | ĐẠT | M3 |
| question-preview | ĐẠT | Chỉ có điện thoại và iPad dọc |

### Phòng viết, Full Test (không có ảnh điện thoại, đúng yêu cầu)

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| writing-task1 | ĐẠT | M4, M5 |
| writing-task2-draft | ĐẠT | M4, M5 |
| writing-sample | ĐẠT | M6 |
| writing-grading | ĐẠT | M7 |
| writing-quota-used-up | ĐẠT | Không thấy lỗi |
| full-test-session | ĐẠT | Không thấy lỗi |
| full-test-proctor | **CẦN SỬA** | S5; M8 |
| full-test-results | ĐẠT | M9. Phần dưới bị cắt, chưa kết luận được |

### Kết quả, chi tiết bài

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| results-task1 | **CẦN SỬA** | S1, S2; M10, M11, M12 |
| results-task2 | **CẦN SỬA** | S1, S2; M10, M11 |
| results-empty | ĐẠT | Không thấy lỗi |
| submission-task1 | **CẦN SỬA** | S1, S2; M10, M12 |
| submission-task2-errors | **CẦN SỬA** | S1, S2; M10, M13 |
| submission-task2-logic | ĐẠT | M11, M13 |
| submission-task2-rewrite | ĐẠT | M13 |
| shared-result | **CẦN SỬA** | S1, S2; M14. Phần dưới trên điện thoại bị cắt, chưa kết luận được |

### Tiến bộ, lịch sử, xếp hạng, hồ sơ

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| tracking | ĐẠT | M15. Hai tab "Theo tiêu chí" và "Phân tích lỗi" không có ảnh, chưa kết luận được |
| tracking-empty | ĐẠT | Không thấy lỗi |
| history | ĐẠT | M16. Phân trang không có trong ảnh, chưa kết luận được |
| history-empty | ĐẠT | Không thấy lỗi |
| leaderboard | ĐẠT | Không thấy lỗi |
| profile | ĐẠT | M17. Nút gia hạn cho gói đã hủy đang được sửa, chưa có trong ảnh |
| account-menu | **CẦN SỬA** | S3 |

### Gói, thanh toán

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| plans | ĐẠT | M18 |
| plans-active | ĐẠT | Không thấy lỗi |
| plans-cancelled | ĐẠT | Phần sửa nút gia hạn chưa có trong ảnh |
| checkout-creating | **CHƯA KẾT LUẬN ĐƯỢC** | Bản tối đạt ở 3 cỡ. Bản sáng trắng hoàn toàn ở 3 cỡ, nhiều khả năng do chụp quá sớm (mục 4) |
| checkout-qr | ĐẠT | Hướng dẫn cuối trang trên iPad và điện thoại bị cắt, chưa kết luận được |
| checkout-paid | ĐẠT | M19 |
| checkout-expired | ĐẠT | Không thấy lỗi |
| checkout-failed | ĐẠT | Không thấy lỗi |

### Tài khoản

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| sign-in | ĐẠT | Nút Google và vạch "hoặc" không có trong ảnh (bản thử tắt Google), chưa kết luận được |
| sign-up | **CẦN SỬA** | S4. Nút Google như trên |
| forgot-password | ĐẠT | Không thấy lỗi |
| reset-password | ĐẠT | M20 |
| reset-password-expired | ĐẠT | Không thấy lỗi |
| google-return-failed | ĐẠT | M21 |
| google-return-pending | ĐẠT | Không thấy lỗi |

### Làm quen

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| onboarding-1-path | ĐẠT | Không thấy lỗi |
| onboarding-2-current-band | ĐẠT | Không thấy lỗi |
| onboarding-3-entry-test | ĐẠT | M22 |
| onboarding-3-entry-result | ĐẠT | Không thấy lỗi |
| onboarding-4-target-band | ĐẠT | Không thấy lỗi |
| onboarding-5-done | ĐẠT | M23 |

### Trang lỗi, pháp lý

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| not-found | ĐẠT | Không thấy lỗi |
| page-error | **CẦN SỬA** | S6 |
| privacy | **CẦN SỬA** | S8 (nội dung; bố cục đạt) |
| terms | **CẦN SỬA** | S7 (nội dung; bố cục đạt) |

### Admin

| Màn | Kết luận | Lỗi và ghi chú |
|---|---|---|
| admin-overview | ĐẠT | M24 |
| admin-users | ĐẠT | M24 |
| admin-questions | **CẦN SỬA** | S9; M24 |
| admin-question-edit | ĐẠT | M25 |
| admin-feedback | ĐẠT | M24 |
| admin-zoom | ĐẠT | Chỉ có bản sáng 1440; bản tối, iPad, điện thoại chưa kết luận được |

## 4. Hai điểm lạ đến từ cách chụp

**Nút "Bắt đầu viết" và "Bắt đầu Full Test" trên điện thoại: lỗi ảnh, không phải lỗi app.** Chụp cả trang dài làm trình duyệt mất trạng thái cảm ứng, nên app chuyển sang kiểu desktop đúng lúc chụp. Tôi thử lại bằng một trang trống với cùng Playwright: ở 390px, trang dài hơn màn hình thì `(pointer: coarse)` đổi từ đúng sang sai; trang ngắn thì không đổi. Ảnh question-preview, chụp đúng khung màn hình, có nút "Xem đề". Nên chụp lại ba màn questions-* trên điện thoại với `viewportOnly`.

**checkout-creating bản sáng trắng trơn: nhiều khả năng do chụp quá sớm.** Màn này chỉ chờ trang tải xong rồi chụp bản sáng ngay, bản tối chụp sau thì đủ nội dung. Tôi chưa chụp lại để chứng minh. Hướng xử lý: chờ chữ "Đang tạo đơn hàng…" hiện ra rồi mới chụp.

Thanh bên kết thúc giữa trang ở ảnh dài và phông chữ có chân ở khung bài viết cũng do môi trường chụp; tôi không tính là lỗi.

## 5. Đối chiếu với `qa-visual.md`

- **Khớp:** S5, S6, S7, "Task Response" ở Task 1, bảng admin trên điện thoại, chữ "giáo viên".
- **Báo cáo kia chưa nêu:** S1, S2, S3, S4, S8, ảnh trắng của checkout-creating, nút sai trong ảnh điện thoại.
- **Kiểm tra tự động xanh nhưng không bắt được:** ảnh checkout-creating bản sáng trắng trơn.
- **Cần chủ sản phẩm chốt:** S7, S8 và cách gọi "giáo viên" (có sẵn từ develop) trong khi AI chấm bài.

## 6. Chưa kiểm

- Độ tương phản chỉ đánh giá bằng mắt, chưa đo số. Ngoài các điểm ở M2, không thấy chữ nào khó đọc ở hai giao diện.
- Vùng chạm đọc từ ảnh và code, chưa đo trên máy thật. Nút thường đã có vùng chạm 44px trong code.
- Chuyển động, hover, focus, bàn phím ảo, iPad, iPhone và Safari thật.
- Bản tiếng Anh, nút Google, các phần ảnh bị cắt ghi ở mục 3.
- Mọi thay đổi sau 6e63237, gồm phần Fullstack Dev đang sửa.
