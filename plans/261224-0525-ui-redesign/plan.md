---
title: "Đưa UI/UX mới vào app và lên Staging"
description: "Áp prototype redesign vào apps/web theo từng pha nhỏ, chỉ lớp trình bày; deploy lên writebuddy-staging và phối hợp với feat/better-auth."
status: pending
priority: P1
branch: feat/ui-redesign
base: b0d195f
created: 2026-12-24
phases: 15
---

# Đưa UI/UX mới vào app và lên Staging

## Tóm tắt

- Chỉ sửa **lớp trình bày** của `apps/web`. Giữ nguyên hành vi, hợp đồng API, giám sát thi, cách chờ chấm bài, lượt chấm, thanh toán, i18n và chế độ bảo trì.
- Đặc tả hình ảnh: [design-spec.md](design-spec.md). Kế hoạch này không chép lại đặc tả; mỗi pha trỏ tới mục tương ứng.
- 15 pha nhỏ, **chạy tuần tự**. Pha 01–12 không chờ auth. Pha 13 đưa bản đầu lên Staging khi Staging còn dùng Clerk. Pha 14–15 ghép với Better Auth.
- **Bắt đầu được ngay:** pha 01.

Ký hiệu: **[CODE]** đọc repo tại `b0d195f`; **[UNVERIFIED]** chưa kiểm chứng. Đường dẫn không ghi gốc tính từ `apps/web/src/`; component không ghi thư mục nằm trong `app/components/`.

## Mặc định đang dùng (Chief duyệt, **người dùng chưa xác nhận**)

| Chủ đề | Mặc định |
| --- | --- |
| Mèo Cam | Dùng tiết chế, đúng vị trí ở mục 2.6 của đặc tả |
| Chữ | Bài luận serif, giao diện sans |
| Sáng/Tối | Nút trong menu tài khoản và header trang chủ, mặc định Sáng |
| Thanh bên | Thêm Bảng xếp hạng |
| Điện thoại, iPad dọc | Chỉ chặn ở phòng viết và Full Test |
| Gói | Chỉ Free, Premium; B2B là một dòng liên hệ |
| Trang chủ | Bỏ thẻ "Luyện tập thích ứng", lời chứng thực và "60%" |

## Các pha

| Pha | Nội dung | Phụ thuộc | Người làm đề xuất | Rủi ro (khả năng × tác động) |
| --- | --- | --- | --- | --- |
| [01](phase-01-tokens-fonts-theme-i18n.md) | Token, font, theme, khung i18n | không | Fullstack Dev | vừa × cao |
| [02](phase-02-ui-primitives.md) | Component gốc `ui/*` | 01 | Fullstack Dev | vừa × cao |
| [03](phase-03-app-shell-and-device-guard.md) | Khung app, Mèo Cam, trạng thái trống/lỗi, chặn thiết bị | 02 | Fullstack Dev | vừa × cao |
| [04](phase-04-question-bank.md) | Kho đề, tự chọn, thiết lập Full Test | 03 | Fullstack Dev | thấp × vừa |
| [05](phase-05-writing-room.md) | Phòng viết | 03 | Fullstack Dev | vừa × cao |
| [06](phase-06-results-core.md) | Kết quả: khung, band, bài đánh dấu, lỗi | 03 | Fullstack Dev | vừa × cao |
| [07](phase-07-results-sections.md) | Kết quả: logic, viết lại, chia sẻ, chi tiết bài | 06 | Fullstack Dev | thấp × vừa |
| [08](phase-08-full-test.md) | Phiên và kết quả Full Test | 05, 07 | Fullstack Dev | vừa × cao |
| [09](phase-09-progress-history-leaderboard.md) | Tiến bộ, lịch sử, bảng xếp hạng | 03 | Fullstack Dev | thấp × vừa |
| [10](phase-10-plans-checkout.md) | Gói và thanh toán | 03 | Fullstack Dev | thấp × cao |
| [11](phase-11-landing-onboarding-profile.md) | Trang chủ, điều khoản, onboarding, hồ sơ | 03, 10 | Fullstack Dev | thấp × vừa |
| [12](phase-12-theme-toggle-visual-qa.md) | Mở nút Sáng/Tối, nghiệm thu bằng ảnh | 04–11 | Tester + UI/UX Designer | vừa × vừa |
| [13](phase-13-staging-deploy-guard.md) | Script chặn nhầm Worker, **deploy Staging lần A** | 12 | Fullstack Dev + Git Manager | vừa × cao |
| [14](phase-14-merge-better-auth-and-auth-screens.md) | Ghép Better Auth, làm màn xác thực | auth pha 5, 12 | Fullstack Dev | vừa × cao |
| [15](phase-15-staging-deploy-b-and-close.md) | **Deploy Staging lần B**, merge `develop`, tài liệu | 14, auth pha 6 (API) | Git Manager + Tester | vừa × cao |

```text
01 ► 02 ► 03 ► 04 ► 05 ► 06 ► 07 ► 08 ► 09 ► 10 ► 11 ► 12 ► 13 (Staging A, còn Clerk)
                                                         └──► 14 ► 15 (Staging B, Better Auth)
feat/better-auth:  1 ► 2 ► 3 ► 4 ► 5 ─────────────────────────┘    └ cùng lúc với auth pha 6
```

**Song song (chỉ khi thật cần):** file không chồng nhau ở các cặp 04 với 06, 09 với 10. Mọi cặp khác chạy tuần tự.

## Quy tắc máy 11 GB RAM

1. Mỗi lúc chỉ một lệnh nặng (`build`, `typecheck`, `pnpm test:ci`, Playwright, `pnpm install`) trên **cả hai** worktree. Bọc lệnh bằng khoá chung: `flock -w 1800 /data/projects/.writebuddy-heavy.lock <lệnh>`. Phiên làm auth cũng phải dùng khoá này; Chief cần báo cho họ.
2. Đặt `NODE_OPTIONS=--max-old-space-size=3072` cho build và typecheck.
3. Trong pha chỉ chạy test liên quan. Bộ web đầy đủ chạy một lần cuối pha. `pnpm test:ci` và build chỉ chạy ở pha 12, 14, 15 và trước mỗi lần deploy.
4. Playwright luôn `--workers=1` (cấu hình repo đang để chạy song song).
5. Tiến trình bị giết (SIGKILL): kiểm RAM trống, chờ rồi chạy lại **một mình** lệnh đó. Không tính là test hỏng.

## Phân loại mọi route

"Làm lại" = đổi bố cục theo đặc tả. "Chỉ token" = tự đổi theo màu và component gốc, không sửa bố cục.

| Route (`routes/`) | Loại | Pha |
| --- | --- | --- |
| `__root` | Bọc theme, 404 và lỗi toàn trang | 01 (404, lỗi: 03) |
| `index` (`/`) | Làm lại qua `landing-page` | 11 |
| `terms` | Làm lại nhẹ, **không đổi chữ** | 11 |
| `privacy` | Làm lại nhẹ, không đổi chữ | 14 (file auth sở hữu) |
| `maintenance` | Giữ nguyên, xem "Để sau" | – |
| `shared.$shareToken` | Kết quả nhận kiểu mới ở 06–07; header và bình luận ở 14 | 14 |
| `onboarding`, `onboarding/index` | Làm lại các bước; layout ngoài ở 14 | 11, 14 |
| `_auth`, `_auth/sign-in`, `_auth/sign-up`, `_auth/sso-callback` | Làm lại | 14 |
| `_auth/forgot-password`, `_auth/reset-password` (auth tạo) | Làm lại | 14 |
| `_app` | Bỏ chặn thiết bị | 03 |
| `_app/questions` | Làm lại | 04 |
| `_app/results` | Làm lại | 06 |
| `_app/submissions`, `_app/submissions.index` | Làm lại | 09 |
| `_app/submissions.$submissionId` | Làm lại | 07 |
| `_app/tracking` | Làm lại | 09 |
| `_app/leaderboard` | Làm lại | 09 |
| `_app/profile` | Làm lại; form tên và ảnh ở 14 | 11, 14 |
| `_fullscreen` | Header, chặn thiết bị theo đường dẫn | 03 |
| `_fullscreen/submit.$questionId` | Làm lại qua `EssaySubmission`, không sửa file route | 05 |
| `_fullscreen/full-test`, `_fullscreen/full-test.results` | Làm lại qua component, không sửa file route | 08 |
| `_fullscreen/plans`, `_fullscreen/checkout` | Làm lại | 10 |
| `admin`, `admin/index`, `admin/feedback`, `admin/questions`, `admin/questions.index`, `admin/questions.$questionId`, `admin/users`, `admin/users.index`, `admin/users.$userId`, `admin/users.$userId.index`, `admin/users.$userId.submissions.$submissionId` | Chỉ token | 01–02, kiểm ở 12 |

## Quyền sở hữu file

Danh sách đầy đủ nằm ở mục "File Ownership" của từng pha. File không có trong danh sách của pha thì **không được sửa**. Các file bàn giao qua nhiều pha, luôn tuần tự:

| File | Pha | Mỗi pha sửa gì |
| --- | --- | --- |
| `i18n/locales/{vi,en}/results.json` | 01 → 06 → 07 | 01 tạo rỗng; 06, 07 thêm khoá của mình |
| `i18n/locales/{vi,en}/shell.json` | 01 → 02 → 03 | 01 tạo rỗng; 02, 03 thêm khoá của mình |
| Các JSON mới khác | 01 → pha sở hữu | 01 tạo rỗng để `i18n/index.ts` không phải sửa lại |
| `app/theme-config.ts` | 01 → 12 | 12 đổi cờ mở nút Sáng/Tối |
| `routes/_app.tsx`, `routes/_fullscreen.tsx` | 03 → 14 | 14 chỉ gỡ xung đột |
| `account-menu.tsx` | 12 → 14 | 12 chèn một dòng; 14 gỡ xung đột và chỉnh kiểu |
| `essay-annotation-view.tsx` và các file `grading-*` | một pha duy nhất | Xem 06, 07 |
| `test/no-hardcoded-palette.test.ts`, `tests/e2e/ui-redesign-visual.spec.ts` | 12 → 14 | 12 tạo; 14 thêm màn đăng nhập, quên và đặt lại mật khẩu |
| `docs/design-guidelines.md` | 12 → 15 | 15 chỉ bổ sung ảnh/đường dẫn nếu thiếu |

Không pha nào sửa: `packages/*`, `apps/api`, `apps/api-worker`, `common.json` (trừ pha 14), `maintenance-*`, `admin-*` và `routes/admin*` (chỉ nhận token), `onboarding-guard.tsx`, `figma/ImageWithFallback.tsx`, `feedback-context-cell.tsx`, `app/hooks/use-exam-proctor.ts`, `app/hooks/exam-proctor-dom.ts`, `app/api-client.ts`, `pnpm-lock.yaml`, `package.json`.

### i18n: vì sao dùng file mới

`auth.json` và `common.json` sẽ bị auth pha 4 sửa. Redesign đặt chuỗi mới vào namespace riêng: `shell`, `questions`, `studio`, `results`, `exam`, `progress`, `billing`, `landing`, `account`. Chuỗi cũ vẫn đọc ở chỗ cũ. Nhờ vậy hai nhánh không đụng nhau ở JSON và các test đang đọc `auth.json`, `common.json` không hỏng.

## Phối hợp với `feat/better-auth`

Nguồn: `/data/projects/wt-better-auth/plans/261224-0510-clerk-to-better-auth/` (chỉ đọc).

### Hai lần lên Staging

| Lần | Khi nào | Build từ | Auth trong web | API Staging |
| --- | --- | --- | --- | --- |
| **A** (pha 13) | Xong pha 12, API Staging **còn Clerk** | `feat/ui-redesign` | Clerk Development | Không đổi |
| **B** (pha 15) | Xong pha 14, đúng lúc auth pha 6 đổi API | `feat/ui-redesign` **đã chứa** `feat/better-auth` | Better Auth | Better Auth |

Ở lần B, bước "Deploy web" của auth pha 6 (bước 4) dùng bản build ghép này, **không** dùng bản build từ riêng `feat/better-auth`. Nếu không, UI mới biến mất khỏi Staging. Chief cần báo việc này cho người chạy auth pha 6.

### Nếu thứ tự thực tế khác

| Tình huống | Cách làm |
| --- | --- |
| Auth lên Staging trước khi redesign xong pha 12 | Auth deploy bình thường từ nhánh của họ. Redesign **bỏ pha 13 lần A**, chỉ làm phần script, rồi 14 và 15 |
| Đã deploy A, auth bị chờ lâu (thiếu việc của chủ dự án) | Staging giữ bản A. Chief có thể merge redesign vào `develop` trước; khi đó auth merge `develop` vào nhánh mình và giữ các dòng ở bảng xung đột dưới |
| Auth chỉ cần vá API trên Staging | Không deploy web |

### Thứ tự merge vào `develop`

1. `feat/better-auth` trước, sau khi nghiệm thu Staging lần B.
2. `feat/ui-redesign` sau. Nhánh này đã chứa auth nên không còn xung đột.
3. **Không merge `develop` → `main`** từ lúc auth vào `develop` cho tới giờ chuyển API production. Người dùng mới yêu cầu Staging, nên kể cả khi redesign vào `develop` trước, việc lên `main` vẫn cần họ đồng ý.

### File dễ xung đột

| File | Redesign sửa sớm | Quy tắc khi ghép (pha 14) |
| --- | --- | --- |
| `routes/_app.tsx` | Bỏ `ProductDeviceGuard` và import của nó | Lấy bản auth, xoá lại guard |
| `routes/_fullscreen.tsx` | Header, `enabled` của guard, liên kết bỏ qua | Lấy provider/auth của auth, giữ JSX của redesign |
| `account-menu.tsx` | Một import, một dòng `<ThemeMenuItems />` | Lấy bản auth, chèn lại hai dòng |
| `auth/*`, `routes/_auth*`, `routes/index`, `routes/privacy`, `routes/onboarding`, `routes/shared.$shareToken`, `routes/admin`, `routes/_fullscreen/{submit.$questionId,full-test,full-test.results}`, `custom-profile-form`, `onboarding-guard`, `admin-gate`, `admin-users-list`, `use-email-capture`, `main.tsx`, `api-client.ts`, `auth.json`, `common.json`, `routeTree.gen.ts`, `package.json`, `pnpm-lock.yaml` | **Không sửa trước pha 14** | Không có xung đột |

Quy tắc chung: logic auth luôn theo `feat/better-auth`; redesign chỉ sửa `className`, bố cục JSX và chuỗi.

## Ma trận test

| Lớp | Công cụ | Pha |
| --- | --- | --- |
| Token đủ ở hai chế độ, tương phản đạt ngưỡng | Test mới đọc `theme.css` | 01 |
| Khoá `vi` và `en` khớp nhau | Test mới cho mọi namespace | 01, chạy lại mọi pha |
| Chặn thiết bị đúng đường dẫn | `test/product-device-guard.test.ts` | 03 |
| Hành vi phòng viết, chấm, lỗi, khoá nộp | Test sẵn có | 05 |
| Kết quả, tab tiêu chí, mức lỗi | Test sẵn có, cập nhật lớp màu | 01, 06, 07 |
| Giám sát, tự nộp Full Test | Test reducer sẵn có, `tests/e2e/full-test.spec.ts` | 08, 12 |
| Thanh toán | `test/checkout-order-stream.test.ts`, soát tay 5 trạng thái | 10, 12 |
| Không còn màu viết cứng | Test mới, có danh sách miễn trừ | 12 |
| Hình ảnh | Ảnh mọi màn × Sáng/Tối × desktop, iPad, 390 px | 12, 15 |
| Chặn deploy nhầm | Test của `scripts/deploy-web-staging.mjs` | 13 |
| Đăng nhập thật | Soát tay trên Staging | 13, 15 |

Lệnh chung cuối mỗi pha:

```bash
export NODE_OPTIONS=--max-old-space-size=3072
flock -w 1800 /data/projects/.writebuddy-heavy.lock pnpm --filter @writebuddy/web typecheck
flock -w 1800 /data/projects/.writebuddy-heavy.lock pnpm --filter @writebuddy/web test
git diff --name-only   # đối chiếu với File Ownership của pha
```

## Quay lại bản cũ

- **Từng pha:** mỗi pha là một commit riêng; `git revert` commit đó. Pha 01–03 là nền, revert thì phải revert các pha sau trước.
- **Staging lần A:** `wrangler rollback` về version đã ghi trước khi deploy. Không ảnh hưởng dữ liệu.
- **Staging lần B:** web và API phải cùng loại auth. Quay web về bản Better Auth không có UI mới, hoặc quay **cả hai** theo auth pha 6. Chi tiết ở pha 15.
- **Riêng chế độ Tối:** đổi cờ trong `app/theme-config.ts` về `false`; mọi người quay về Sáng.

## Rủi ro chính

| Rủi ro | Dấu hiệu | Giảm thiểu |
| --- | --- | --- |
| Deploy nhầm Worker production (`apps/web/wrangler.toml` có `name = "writebuddy"`) | – | Cấu hình Staging riêng và script chặn, pha 13. Cấm `pnpm deploy:web` |
| Hai nhánh ghi đè nhau trên Staging | UI mới hoặc đăng nhập biến mất | Bản build mang mã commit; script từ chối nếu thiếu commit đang chạy |
| Web Clerk gặp API Better Auth, hoặc ngược lại | Mọi lời gọi 401 | Script kiểm `/api/auth/ok` trước khi deploy |
| Mất bài khi iPad xoay dọc giữa lúc viết: guard gỡ hẳn trang khỏi màn hình [CODE] | Ô soạn trống sau khi xoay lại | **Lỗi có sẵn, chưa thử trên máy.** Ngoài phạm vi trình bày; xem "Cần người dùng quyết" |
| Test đọc mã nguồn hỏng vì đổi JSX | Test đỏ dù giao diện đúng | Mỗi pha liệt kê chuỗi bắt buộc giữ |
| Chữ Việt bị rớt dấu do thiếu bộ ký tự font | Chữ có dấu khác nét | Tự host cả bộ `latin` và `vietnamese`; ảnh kiểm ở pha 12 |
| Hết RAM | SIGKILL | Mục "Quy tắc máy" |

## Chỗ đặc tả cần hiểu khác đi

1. **Trang bảo trì** (mục 4 bảo đổi sang token): `test/maintenance-ui.test.tsx` khoá màu và lớp cụ thể, trang đã có bản tối. Kế hoạch để nguyên và chuyển sang "Để sau".
2. **Đăng ký** (họ và tên 2 cột, mã 6 số): kế hoạch auth dùng một ô "Họ tên" và bỏ bước mã. Theo auth.
3. **Phòng viết "chỉ bọc `submit.$questionId` và `full-test`":** thực hiện tại `_fullscreen.tsx` theo đường dẫn để không sửa hai file route của auth.
4. **`__root.tsx`** không nằm trong danh sách sửa của auth pha 4, nên theme làm được ngay ở pha 01.
5. **Chuỗi trang chủ** nằm trong `auth.json`. Khoá cũ giữ nguyên chỗ; chuỗi mới vào `landing.json`.

## Để sau

Quick Drill, streak, lọc đã làm/chưa làm, tìm kiếm đề, lưu nháp phòng viết, tạm dừng đồng hồ, chèn collocation vào bài, lời nhận xét riêng của Mèo Cam, gói Pro và danh sách chờ, giá B2B, dòng "Lịch sử bài viết (sắp ra mắt)" trong `packages/contracts`, màu token cho trang bảo trì, file mascot chuẩn, xoá ba component không dùng (`recent-attempts-inline`, `grading-vocabulary-enhancements-section`, `grading-results-inline-errors-section`), Google Analytics đang đếm cả lượt truy cập Staging (`index.html` ghi cứng mã).

## Cần người dùng quyết hoặc làm

| Việc | Khi nào cần | Nếu chưa có |
| --- | --- | --- |
| Xác nhận bảng mặc định ở trên | Trước pha 13 | Dùng mặc định |
| Đăng nhập Cloudflare trên máy này còn hiệu lực hay không [UNVERIFIED] | Pha 13 | Nếu hết hạn, chủ dự án đăng nhập lại |
| Workers Paid, Google OAuth, Resend (từ kế hoạch auth) | Pha 15 | Staging giữ bản A |
| Có sửa lỗi mất bài khi xoay iPad trong đợt này không | Bất kỳ | Mặc định: không, báo thành việc riêng |
| Lên production | Sau pha 15 | Không làm |

## Chưa kiểm chứng

- Staging web hiện do ai, từ commit nào, bằng cách nào deploy, và trỏ tới API nào.
- Giá trị build của Staging (khoá Clerk Development, địa chỉ API). Pha 13 phải xác định trước khi build.
- Chưa chạy test, typecheck hay build nào trong lượt lập kế hoạch này.
