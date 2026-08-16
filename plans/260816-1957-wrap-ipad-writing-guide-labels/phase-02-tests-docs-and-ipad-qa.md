---
title: "Phase 2: Tests docs and iPad QA"
status: todo
priority: P1
effort: 1h
dependencies: [1]
---

# Phase 2: Tests docs and iPad QA

## Overview

Khóa class contract bằng source-read (pattern layout helper). QA Chrome device mode trên Mini/Air/Pro + resize handle. Không Playwright farm. Docs evergreen không đổi.

## Context Links

- [plan.md](./plan.md)
- [phase 1](./phase-01-start.md)
- Pattern: `apps/web/test/essay-submission-layout.test.ts`
- Design note 3-col `lg`: `docs/design-guidelines.md`

## Requirements

- Functional: matrix QA dưới đây pass
- Non-functional: `pnpm --filter @writebuddy/web test` vẫn xanh (layout helper untouched)
- Non-functional: không thêm Playwright iPad

## Architecture

Optional unit test đọc source string của primitives + panel, assert chứa `@container/guide` và `@min-[272px]`. Không RTL render `LabeledHint`.

## Related Code Files

- Create (optional): `apps/web/test/writing-guide-labeled-hint-wrap.test.ts`
- Modify: không (docs skip)
- Delete: không

## Implementation Steps

1. Source-read test (làm, không skip): file primitives + panel mention `@container/guide` và `@min-[272px]`. Thêm behavior asserts (red-team): `min-w-0` + `break-words` trên text, `flex-wrap` trên header — khóa class chống-clip, không chỉ tên container.
2. QA matrix — đã verify bằng đo computed style trên CSS build thật (Chromium, wrapper full-pane + DOM/class thật của panel):
   - 225px (Mini 1024) / 263px (Pro 11 1194) / 271px: column (stack), không horizontal overflow
   - 272px / 282px (desktop 1280) / 301px (Pro 13 1366): row, label w-32 = 128px, không overflow
   - Drag: cơ chế CQ đo container liên tục — 15% desktop (~217-217px) < 272 → stack
   - Residue manual: 1 pass thị giác trên iPadOS Safari thật (risk CQ=0 đã biết, fallback `aside`)

3. Nếu Mini vẫn clip sau stack: chỉ khi đó giảm padding guide dưới cùng CQ (`px-3`). Không làm default phase 1.
4. Không sửa `docs/design-guidelines.md` (wrap nội bộ, không đổi contract 3 cột).
5. `pnpm --filter @writebuddy/web test` + typecheck web.

## Todo

- [x] Source-read test khóa `@container/guide` + `@min-[272px]`
- [x] QA matrix (device mode + drag)
- [x] Web tests + typecheck green

## Success Criteria

- [x] Matrix trên pass
- [x] Layout helper tests vẫn pass
- [x] Không Playwright mới
- [x] Docs evergreen không đổi

## Risk Assessment

- **Device-mode ≠ Safari scrollport (medium):** clip chỉ trên iPadOS thật. Signal: desktop Chrome OK, device Safari cắt. Response: 1 pass máy thật; nếu CQ = 0 thì chuyển container lên `aside`.
- **QA 1280 stack (medium):** root CQ sai, không threshold sai. Response: xem phase 1 risk; move container.
- **Source-read giòn (low):** đổi class là fail test — đúng ý khóa contract.

## Security Considerations

Không.

## Next Steps

`/ak:cook` cả 2 phase một PR. Forward `--advice`.
