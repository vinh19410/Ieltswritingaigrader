---
phase: 3
title: "i18n Strings"
status: pending
priority: P2
dependencies: [1]
---

# Phase 3: i18n Strings

## Overview

Add all new translation keys for the Custom tab to both `en` and `vi` locale files.

## Related Code Files

- Modify: `apps/web/src/i18n/locales/en/common.json`
- Modify: `apps/web/src/i18n/locales/vi/common.json`

## Keys to Add

Add a `customQuestion` block at the top level of each locale file:

```json
"customQuestion": {
  "tab": "Custom",
  "badge": "Your own question",
  "title": "Write from your own prompt",
  "subtitle": "Type a question below, optionally attach a reference image, then start writing.",
  "taskLabel": "Task type",
  "promptLabel": "Question prompt",
  "promptPlaceholder": "Paste or type the IELTS question here…",
  "promptCharCount": "{{count}}/2000",
  "imageLabel": "Reference image (optional)",
  "imageDropHint": "Drag & drop or click to upload",
  "imageAccept": "PNG, JPG, JPEG, WEBP — max 5 MB",
  "imageTooBig": "Image must be under 5 MB.",
  "imageRemove": "Remove image",
  "startCta": "Start Writing"
}
```

Vietnamese (`vi`) translations:

```json
"customQuestion": {
  "tab": "Đề custom",
  "badge": "Câu hỏi tự nhập",
  "title": "Luyện viết với đề tự chọn",
  "subtitle": "Nhập câu hỏi bên dưới, đính kèm hình ảnh nếu cần, rồi bắt đầu viết.",
  "taskLabel": "Loại task",
  "promptLabel": "Nội dung câu hỏi",
  "promptPlaceholder": "Dán hoặc nhập câu hỏi IELTS vào đây…",
  "promptCharCount": "{{count}}/2000",
  "imageLabel": "Hình ảnh đính kèm (tuỳ chọn)",
  "imageDropHint": "Kéo thả hoặc bấm để tải lên",
  "imageAccept": "PNG, JPG, JPEG, WEBP — tối đa 5 MB",
  "imageTooBig": "Hình ảnh phải nhỏ hơn 5 MB.",
  "imageRemove": "Xoá hình",
  "startCta": "Bắt đầu viết"
}
```

## Implementation Steps

1. Open `apps/web/src/i18n/locales/en/common.json`, add `customQuestion` block after the `questions` block.
2. Open `apps/web/src/i18n/locales/vi/common.json`, add the Vietnamese `customQuestion` block in the same position.
3. Verify `useTranslation('common')` with `t('customQuestion.tab')` resolves correctly in the component.

## Success Criteria

- [ ] Both locale files parse as valid JSON.
- [ ] All keys used in `custom-question-setup.tsx` are present in both locales.
- [ ] No missing-key warnings in browser console.
