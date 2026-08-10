---
phase: 2
title: "UI: Type field thành Select filter theo Task"
status: pending
priority: P1
effort: "1-1.5h"
dependencies: [1]
---

# Phase 2: UI dropdown

## Overview

Đổi field `Type` trong `AdminQuestionFormDialog` từ `QuestionInputField` (text input) sang `<Select>` (shadcn) với options bám theo Task đang chọn trong form (`task1` → `TASK1_ESSAY_TYPES`, `task2` → `TASK2_ESSAY_TYPES` từ contracts). Khi user đổi Task, reset field `type` nếu giá trị hiện tại không thuộc list mới. Không refactor `custom-question-setup.tsx`.

## Requirements

- Functional:
  - Field `type` render bằng `<Select>` như field `task` cùng dialog (line 137-157 hiện tại).
  - Options bind vào `TASK1_ESSAY_TYPES` khi `form.watch('task') === 'task1'`, `TASK2_ESSAY_TYPES` khi `'task2'`.
  - Khi Task đổi:
    - Nếu `type` hiện tại KHÔNG thuộc list mới → set `type` về default: `'bar chart'` cho task1, `'opinion'` cho task2 (khớp `DEFAULT_ESSAY_TYPE` ở `custom-question-setup.tsx:28`).
    - Nếu thuộc list mới (không xảy ra vì 2 list disjoint, nhưng guard vẫn giữ) → giữ nguyên.
  - Khi mở dialog edit record có `type ∈ options` → dropdown hiển thị đúng giá trị.
  - Không có legacy machinery: sau Phase 1 DB gate, mọi record có `type ∈ essayTypeSchema`. Nếu bất chấp gate có value invalid (drift sau ship), effect reset-theo-task sẽ set về default + `console.warn` — chấp nhận behavior này để giữ code đơn giản (KISS).
  - `questionFormSchema.type` (ở `admin-question-form-fields.tsx:25`) đổi từ `z.string().trim().min(1)` sang `essayTypeSchema` để zodResolver validate ngay client-side.
  - `EMPTY_QUESTION_FORM_VALUES.type` đổi từ `""` sang `'bar chart'` (default cho task mặc định `task1`).
  - **KHÔNG refactor `custom-question-setup.tsx`**: giữ nguyên `TASK1_ESSAY_TYPES` / `TASK2_ESSAY_TYPES` local (list curated cho user-facing UI). Admin dùng constants full-list từ contracts. Hai UI có mục đích khác — DRY không bắt buộc.
- Non-functional:
  - Không đổi cấu trúc grid layout (giữ `sm:grid-cols-2` với Task/Type cùng hàng).
  - Không đổi label / placeholder text tiếng Việt.
  - Reuse component `<Select>` từ `./ui/select` (đã import sẵn ở `admin-question-form-dialog.tsx:27`).

## Architecture

### Component: `admin-question-form-dialog.tsx`

Thay block Type input (line 158):

```tsx
<QuestionInputField control={form.control} name="type" label="Type" placeholder="vd: bar chart, opinion" />
```

bằng `FormField` với `<Select>`:

```tsx
<FormField
  control={form.control}
  name="type"
  render={({ field }) => {
    const currentTask = form.watch("task");
    const options = currentTask === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
    return (
      <FormItem>
        <FormLabel>Type</FormLabel>
        <Select value={field.value} onValueChange={field.onChange}>
          <FormControl>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          </FormControl>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt} value={opt}>{opt}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FormMessage />
      </FormItem>
    );
  }}
/>
```

### Task-change reset logic

Trong `AdminQuestionFormDialog`, subscribe `task` bằng `form.watch`, chạy `useEffect` reset `type` nếu invalid; **guard bằng ref** để không clobber giá trị `type` của record đang edit lúc mở dialog:

```tsx
const watchedTask = form.watch("task");
const isInitializingRef = useRef(false);

useEffect(() => {
  if (open) {
    isInitializingRef.current = true;
    form.reset(toFormValues(editingQuestion));
    setImagePreviewFailed(false);
    // Release guard after reset settles (microtask); task-watch effect below
    // sẽ chạy nhưng đọc được value đã reset và bỏ qua reset nếu hợp lệ.
    queueMicrotask(() => { isInitializingRef.current = false; });
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [open, editingQuestion]);

useEffect(() => {
  if (isInitializingRef.current) return;
  const currentType = form.getValues("type");
  const validOptions = watchedTask === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
  if (!validOptions.includes(currentType as EssayType)) {
    if (currentType) console.warn(`[admin-question-form] type "${currentType}" invalid for ${watchedTask}, resetting`);
    form.setValue("type", watchedTask === "task1" ? "bar chart" : "opinion", {
      shouldDirty: true,
      shouldValidate: true,
    });
  }
}, [watchedTask]);
```

Cách này đảm bảo: (a) mở edit record hợp lệ → `type` giữ nguyên; (b) user đổi Task sau khi dialog đã mở → reset về default; (c) record drift sau ship → console.warn + reset default (chấp nhận, không có legacy machinery).

### Không refactor `custom-question-setup.tsx`

Giữ nguyên `TASK1_ESSAY_TYPES` / `TASK2_ESSAY_TYPES` local ở `custom-question-setup.tsx:18-27`. Admin form dùng full-list từ contracts, user-facing giữ list curated. Rationale: hai UI có mục đích khác (admin cần đầy đủ 18 giá trị bao gồm `unknown`; user chỉ nên thấy list curated).

## Related Code Files

- Modify: `apps/web/src/app/components/admin-question-form-dialog.tsx` — thay text input bằng Select, thêm task-change reset effect với ref guard.
- Modify: `apps/web/src/app/components/admin-question-form-fields.tsx` — siết `questionFormSchema.type` về `essayTypeSchema`, đổi `EMPTY_QUESTION_FORM_VALUES.type` sang `'bar chart'`.
- Read (không sửa): `apps/web/src/app/components/custom-question-setup.tsx` — verify list local giữ nguyên.
- Read: `apps/web/src/app/components/ui/select.tsx` — verify `<Select>` props signature.

## Implementation Steps

1. Sửa `admin-question-form-fields.tsx`:
   - Import `essayTypeSchema` từ `@writebuddy/contracts`.
   - Đổi `type: z.string().trim().min(1, "Bắt buộc")` → `type: essayTypeSchema`.
   - Đổi `EMPTY_QUESTION_FORM_VALUES.type` từ `""` → `"bar chart"`.
2. Sửa `admin-question-form-dialog.tsx`:
   - Import `TASK1_ESSAY_TYPES`, `TASK2_ESSAY_TYPES`, `type EssayType` từ `@writebuddy/contracts`.
   - Thay `QuestionInputField` cho `name="type"` bằng `FormField` + `Select` (block ở Architecture).
   - Thêm `isInitializingRef` guard + `useEffect` reset khi task đổi (block ở Architecture).
3. `pnpm --filter @writebuddy/web dev` — chạy web dev.
4. Manual smoke test:
   - Vào `/admin/questions` → click "Thêm câu hỏi" → Type là dropdown, default `bar chart` (task1). Đổi Task sang `task2` → Type reset về `opinion`, options đổi.
   - Edit record task1 (chart type) → dropdown hiển thị đúng, KHÔNG bị reset về `bar chart`.
   - Edit record task2 (`opinion`) → dropdown hiển thị `opinion`, KHÔNG bị reset.
   - Submit form với dropdown value → POST/PUT thành công.
   - Vào `/checker` (hoặc route user-facing tương đương) → dropdown Type Task 2 vẫn chỉ có 4 option cũ (`opinion`/`discussion`/`advantages`/`problem-solution`), KHÔNG xuất hiện `unknown`/`agree or disagree`/...
5. `pnpm run typecheck` + `pnpm run check` + `pnpm test`.
6. E2E (nếu có test cover admin popup): `pnpm run test:e2e -- admin-questions` (adjust filter).

## Success Criteria

- [ ] Field Type render `<Select>` với chevron, không còn `<Input>`.
- [ ] Options đúng list theo Task đang chọn (full 18 giá trị `essayTypeSchema`).
- [ ] Đổi Task → Type reset về default nếu invalid, giữ nguyên nếu valid.
- [ ] Mở edit record `task2/opinion` → Type field giữ `opinion`, KHÔNG bị effect reset clobber về `bar chart`.
- [ ] Client-side zod validate reject submit khi `type` không phải `EssayType` (defense-in-depth).
- [ ] `custom-question-setup.tsx` giữ nguyên constants local — dropdown user-facing KHÔNG đổi.
- [ ] `pnpm run typecheck`, `pnpm run check`, `pnpm test` pass.
- [ ] Manual: create + edit qua UI thành công, DB record đúng type.

## Risk Assessment

- **Risk (TOP):** Effect reset chạy sau `form.reset()` khi mở edit dialog → clobber giá trị `type` của record đang edit về default. **Mitigation:** `isInitializingRef` set trong `[open, editingQuestion]` effect, release qua `queueMicrotask`; task-watch effect early-return khi ref còn true. **Signal:** manual test — mở record task2 `opinion` → Type giữ `opinion`. **Response nếu vẫn clobber:** thêm điều kiện `watchedTask === editingQuestion?.task` để skip reset trong lần render đầu.
- **Risk:** `form.watch("task")` trigger re-render loop khi effect setValue lại chính field task. **Mitigation:** effect chỉ setValue field `type`, không đụng `task` → không loop. **Signal:** browser hang/console warning.
- **Risk:** `EMPTY_QUESTION_FORM_VALUES.type = "bar chart"` khiến zod parse fail nếu `essayTypeSchema` chưa deploy (mismatch phase order). **Mitigation:** Phase 1 phải merge trước; typecheck sẽ bắt.
