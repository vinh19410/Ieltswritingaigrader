# Brainstorm — Full Test Anti-Cheat / Proctoring (thoát tab → cảnh báo → auto-nộp)

- Ngày: 2026-07-21 12:07
- Loại: Brainstorm design doc (chưa tạo plan)
- Trạng thái: Đã chốt thiết kế, chờ lên plan sau
- Scope UI đã chốt: **CHỈ thêm chống gian lận**, giữ nguyên layout session hiện tại

## 1. Problem statement & requirements

Mục Full Test đã tồn tại (setup bốc cặp đề → session 60' → results) nhưng làm bài "tự do", rời trang thoải mái. Cần thêm lớp chống gian lận kiểu phòng thi CD-IELTS (IDP/BC).

Yêu cầu chốt (qua 2 vòng hỏi):

1. Giữ nguyên layout session; **chỉ** thêm proctoring. Không redesign UI.
2. **Ép fullscreen** khi bấm Start (giống khoá máy phòng thi).
3. Tính vi phạm cho **cả 4 hành vi**: chuyển tab / ẩn trang, blur (click sang app khác), thoát fullscreen, đóng/reload/rời trang.
4. Ngưỡng: vi phạm **1 & 2 → modal cảnh báo "XIN HÃY QUAY LẠI BÀI LÀM"**; vi phạm **3 → tự động nộp bài**.
5. Blur xử lý **coalesce**: 1 khoảng rời liên tục = 1 vi phạm (không double-count với visibilitychange).
6. Reload/đóng tab: **persist bộ đếm + nội dung đang gõ** vào localStorage; reload giữa bài = 1 vi phạm, không mất bài, không reset được bộ đếm.

### Acceptance criteria

- Bấm Start → vào fullscreen (nếu trình duyệt cho); session hiển thị như cũ.
- Rời bài lần 1 → modal chặn "XIN HÃY QUAY LẠI BÀI LÀM", còn 2 lần. Lần 2 → modal, lần cuối. Lần 3 → tự gọi submit, điều hướng sang results.
- 1 hành động rời (vd chuyển tab, bắn cả blur + visibility) chỉ tăng bộ đếm **1**.
- Ta chủ động exitFullscreen lúc nộp/hết giờ → **không** tự tính vi phạm.
- Reload giữa bài → bộ đếm giữ nguyên (không về 0), bài đang gõ còn nguyên, tính thêm 1 vi phạm.
- Trình duyệt từ chối fullscreen → vẫn làm bài được, chỉ bỏ tín hiệu "thoát fullscreen".

### Out of scope

- Không redesign UI theo CD-IELTS (highlight, notes, review/flag, cut/copy/paste).
- Không ghi log integrity lên server (thuần client-side).
- Không dừng đồng hồ khi away (giống thi thật — giờ chạy tiếp).

### Non-negotiable constraints

- Stack: Vite/React + TanStack Router + Zustand (`app-flow-store`) + shadcn ui + i18next.
- File mới ≤ 200 loc (rule modular hoá), kebab-case.
- Không phá contract/behavior của `submitFullTest` hiện có.

## 2. Touchpoints (từ scout)

| File | Vai trò |
|---|---|
| `apps/web/src/app/components/full-test-session.tsx` | Session 60', đã có `submitFullTest()` + auto-nộp `onTimeUp` (tái dùng) |
| `apps/web/src/app/components/full-test-setup.tsx` | Bước confirm có nút Start → chỗ hook `requestFullscreen()` vào click |
| `apps/web/src/app/components/full-test-countdown-timer.tsx` | Mẫu quản event/timer, tham chiếu |
| `apps/web/src/app/app-flow-store.ts` | Zustand + persist localStorage full test → thêm violationCount + live essay |
| `apps/web/src/routes/_fullscreen.tsx` | Layout có nút "Back" tự do rời (SPA, không bắn beforeunload) → cân nhắc chặn khi đang thi |
| `apps/web/src/i18n/locales/{vi,en}/common.json` | Thêm key `fullTest.proctor.*` |

Hiện **chưa có** bất kỳ visibilitychange/fullscreen/proctoring nào trong web app.

## 3. Approaches đã cân nhắc

| Phương án | Ưu | Nhược | Kết luận |
|---|---|---|---|
| **A. Hook `useExamProctor` + pure reducer** | Modular, test được không cần DOM, tách bạch | Thêm file | **Chọn** |
| B. Nhét thẳng vào FullTestSession | Ít file | Component ~195 → >280 loc, vi phạm rule modular, khó test event/coalescing | Loại |
| C. Proctor ở layout `_fullscreen` | Bao mọi route | Over-reach: submit/checkout/plans bị proctor sai | Loại |

## 4. Giải pháp chốt (Approach A)

### 4.1 Cấu trúc file

- **Mới** `apps/web/src/app/hooks/use-exam-proctor.ts` — hook: gắn/tháo event listener, fullscreen, debounce, gọi `onWarn`/`onForceSubmit`; state persist qua store.
- **Mới** `apps/web/src/app/components/full-test-proctor-violation-reducer.ts` — reducer THUẦN (không DOM) tính compliance → vi phạm; unit test riêng.
- **Mới** `apps/web/src/app/components/full-test-proctor-warning-dialog.tsx` — modal chặn "XIN HÃY QUAY LẠI BÀI LÀM".
- **Sửa** `full-test-session.tsx` — gọi hook, render dialog, truyền `submitFullTest` làm `onForceSubmit`; persist essay khi gõ.
- **Sửa** `full-test-setup.tsx` — `requestFullscreen()` trong click Start.
- **Sửa** `app-flow-store.ts` — thêm `fullTestViolationCount`, setter, persist; persist live essay `task1EssayContent/task2EssayContent` khi gõ.
- **Sửa** i18n vi/en.

### 4.2 Mô hình vi phạm (falling-edge, coalesced)

Compliance tổng hợp:

```
isCompliant = isVisible && isFocused && (isFullscreen || fullscreenNotRequired)
```

- Tăng bộ đếm **1** đúng lúc `isCompliant: true → false` (falling edge).
- Trong khi vẫn `false` liên tục → KHÔNG tăng thêm (gộp blur + visibility + fullscreenchange của cùng 1 hành động).
- Debounce ~300ms để gom chùm event bắn gần nhau.
- `isTearingDownRef = true` khi ta chủ động exitFullscreen lúc nộp/hết giờ/auto-nộp → bỏ qua transition này.
- Quay lại compliant cần: visible + focused + (fullscreen lại nếu bắt buộc). Nút "Quay lại bài làm" trong modal re-request fullscreen (cần user gesture).

Reducer thuần nhận `{ type: "visibility"|"focus"|"fullscreen"|"teardown", value }` → trả `{ isCompliant, violationCount, justViolated }`. Test không cần DOM.

### 4.3 Ngưỡng

- `MAX_WARNINGS = 2` (hằng số đầu hook).
- `violationCount === 1` → modal, remaining = 1.
- `violationCount === 2` → modal, cảnh báo lần cuối.
- `violationCount >= 3` → `onForceSubmit()` (gọi `submitFullTest`, đã idempotent qua `didSubmitRef`).

### 4.4 Fullscreen

- `document.documentElement.requestFullscreen()` trong click Start (bước confirm). Fullscreen bám theo document, giữ nguyên qua chuyển route SPA sang `/full-test`.
- Từ chối/không hỗ trợ → `fullscreenNotRequired = true`, degrade an toàn.
- Nộp/hết giờ/auto-nộp → `exitFullscreen()` với cờ teardown.
- iOS Safari: Fullscreen API hạn chế → dựa `ProductDeviceGuard` (đang giới hạn thiết bị) + fallback degrade.

### 4.5 Reload/đóng tab

- `beforeunload` → cảnh báo native rời trang.
- Persist `fullTestViolationCount` + live essay vào localStorage (đã có hạ tầng persist full test).
- Remount giữa bài (phát hiện qua cờ "đang thi" + timer chưa hết) → +1 vi phạm, khôi phục bộ đếm & essay.

### 4.6 UI cảnh báo

Dùng `AlertDialog`/`Dialog` shadcn có sẵn trong `ui/`. Nội dung cố định **"XIN HÃY QUAY LẠI BÀI LÀM"** + số lần còn lại + nút "Quay lại bài làm". `aria-live`, không tự đóng, không có nút X/Escape để đóng ngầm.

## 5. Rủi ro & giảm thiểu

- **Blur false-positive** (IME tiếng Việt, DevTools, popup hệ thống): coalescing giảm double-count; nếu thực tế còn nhiễu → cân nhắc hạ blur thành tín hiệu phụ (chỉ tính khi kèm hidden).
- **Mất bài do auto-nộp oan**: falling-edge + debounce + teardown guard là tuyến phòng thủ chính; cần test kỹ.
- **Back button ở layout `_fullscreen`**: điều hướng SPA không bắn beforeunload → nên ẩn/chặn (confirm) nút Back khi session đang chạy. Đưa vào plan.
- **Đóng tab thật**: không đếm được sau khi đã đóng — chỉ warn beforeunload; bộ đếm persist chỉ hữu ích khi mở lại.
- **Fullscreen cần gesture**: mọi lần re-enter phải từ click của user (nút trong modal), không tự vào được.

## 6. Success metrics & validation

- Unit test reducer: các chuỗi event (chuyển tab, blur-only, fullscreen-exit, teardown, chùm gộp) → bộ đếm đúng, không double-count.
- Manual/E2E: 3 lần rời → auto-nộp + sang results; teardown không tự tính vi phạm; reload giữ bộ đếm + bài.
- Không regression `submitFullTest` (quota, task2 error path, điều hướng results).

## 7. Next steps & dependencies

- Đã chọn: **chỉ viết design doc, chưa tạo plan**. Khi cần: `/ak:plan --tdd <đường-dẫn-báo-cáo-này>` (logic đếm nhiều edge case → nên TDD, viết test reducer trước).
- Không phụ thuộc backend/contract; thuần client-side.

## 8. Unresolved questions

- Back button khi đang thi: ẩn hẳn hay chặn bằng confirm + tính vi phạm? (đề xuất ẩn khi session active — cần chốt lúc lên plan)
- Nếu blur thực tế quá nhiễu sau khi ship: có hạ blur thành tín hiệu phụ không? (theo dõi thực địa rồi quyết)
- ProductDeviceGuard đang chặn thiết bị nào — Full Test có cho tablet/iPad không? (ảnh hưởng khả dụng Fullscreen API)
