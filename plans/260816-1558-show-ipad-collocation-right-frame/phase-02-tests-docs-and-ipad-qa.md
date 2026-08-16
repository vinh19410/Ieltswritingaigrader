---
title: "Phase 2: Tests docs and iPad QA"
status: todo
priority: P1
effort: 1h
dependencies: [1]
---

# Phase 2: Tests, docs, and iPad QA

## Overview

Khóa helper bằng unit test theo viewport Mini/Air/Pro. Một dòng design-guidelines. QA tay Chrome 1024 và 1180.

## Context Links

- Helper (phase 1): `apps/web/src/app/components/essay-submission/essay-submission-layout.ts`
- Test pattern: `apps/web/test/product-device-guard.test.ts`
- Docs: `docs/design-guidelines.md` — thêm bullet **sau** dòng 40 (grading `lg` split). Dòng 39 là DeviceGuard, không overwrite.
- Device guard (không sửa): `apps/web/src/app/components/product-device-guard.tsx`

## Requirements

- Functional: test matrix width × `isCustomQuestion` khớp acceptance plan
- Non-functional: không thêm e2e iPad bắt buộc; QA tay đủ
- Docs: 1 dòng — submit official question dùng 3 cột từ `lg`

## Architecture

Pure function test — không render `ResizablePanel`. Source-read assert (như device-guard test) bắt buộc: `EssaySubmission.tsx` không còn `1280` / `isXl`.

## Related Code Files

- Create: `apps/web/test/essay-submission-layout.test.ts`
- Modify: `docs/design-guidelines.md` (1 dòng Layout)
- Modify: không changelog / system-architecture (không đổi contract)

## Implementation Steps

1. Unit test `getEssaySubmissionLayout`:

   | width | device | custom | showGuide | showCollocations | editor |
   |------:|--------|:------:|:---------:|:----------------:|-------:|
   | 1023 | below lg | no | no | no | 100 |
   | 1024 | Mini 5 landscape | no | yes | yes | 56 |
   | 1024 | Mini 5 | yes | yes | no | 78 |
   | 1133 | Mini 6 landscape | no | yes | yes | 56 |
   | 1180 | Air 11" landscape | no | yes | yes | 56 |
   | 1194 | Pro 11" landscape | no | yes | yes | 56 |
   | 1279 | just below old xl | no | yes | yes | 56 |
   | 1280 | old xl | no | yes | yes | 56 |
   | 1366 | Pro 13" | no | yes | yes | 56 |
   | 1366 | Pro 13" | yes | yes | no | 78 |

2. Assert size invariant: nếu `showGuide && showCollocations` thì 22+56+22=100; nếu chỉ guide thì 22+78=100.

3. Bắt buộc source-read assert: `EssaySubmission.tsx` không chứa `isXl` và không chứa `min-width: 1280`. Đừng viết test regex `/isXl|1280/` trên cả `apps/web` — scope đúng là đúng file component.

4. Chạy `pnpm --filter @writebuddy/web test -- test/essay-submission-layout.test.ts` (hoặc lệnh test web hiện có). Không giấu fail.

5. `docs/design-guidelines.md` Layout: **thêm** 1 bullet sau bullet grading `lg` split (hiện dòng 40). Không sửa dòng 39 (phone/tablet DeviceGuard). Nội dung: submit official question hiện 3 cột (guide / editor / collocations) từ `lg` để iPad Mini/Air/Pro landscape fullscreen ≥1024 cùng desktop.

6. QA tay (dev `localhost:9000`, signed-in, official question `/submit/:id`):
   - Chrome DevTools 1024×768 và 1180×820 — thấy frame Collocations phải
   - Custom `/submit/custom` cùng width — không frame phải
   - Resize <1024 — 1 cột editor
   - Nếu có máy: Mini landscape Safari
   - Chỉ khi editor Mini không viết nổi: ghi note, **không** ẩn guide; mở follow-up ratio

## Success Criteria

- [x] Test matrix trên pass
- [x] Web test file mới xanh
- [x] Design-guidelines cập nhật 1 dòng, claim khớp code
- [ ] QA 1024 và 1180: official = 3 cột; custom = không collo — Playwright 9010 bị redirect Clerk (`sign-in`); storage `.playwright/auth` hết hạn. Layout khóa bằng unit matrix + source-read `EssaySubmission.tsx`.
- [x] `EssaySubmission.tsx` không còn `isXl` / `min-width: 1280px`

## Risk Assessment

- **22/56/22 chật Mini (medium):** signal = QA. Response = follow-up default size, không rollback breakpoint.
- **Lazy-gen trên iPad cohort:** ngoài phase; cold-cache dùng skeleton/generic như desktop. Prewarm CLI local-only — không block ship.
- **Split View <1024:** 1 cột. Chấp nhận.

## Security Considerations

Không. Test không đụng secret / env.
