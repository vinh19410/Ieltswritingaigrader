---
phase: 2
title: "Update API prompt and parser"
status: completed
priority: P1
dependencies: [1]
---

# Phase 2: Update API prompt and parser

## Overview

Update `CollocationService` in the API to:
1. Ask the AI to return `{ phrase, meaning }` objects instead of plain strings.
2. Parse and validate the new shape.

## Related Code Files

- Modify: `apps/api/src/writing-questions/collocation.service.ts`

## Implementation Steps

1. Update `buildPrompt()` for both task1 and task2 to instruct the AI to return items as objects:

```
items là mảng object {"phrase": "...", "meaning": "nghĩa tiếng Việt ngắn gọn"}
```

Full updated JSON schema instruction in prompt:
```
{"groups": [{"category": "...", "items": [{"phrase": "...", "meaning": "..."}]}]}
```

2. Update the parser in `generateWithAI()`:

```ts
// Replace the final .map() that called String():
return (groups as Array<{ category: unknown; items: unknown }>).map((g) => ({
  category: String(g.category),
  items: Array.isArray(g.items)
    ? (g.items as Array<{ phrase?: unknown; meaning?: unknown }>).map((item) => ({
        phrase: String(item?.phrase ?? ''),
        meaning: String(item?.meaning ?? ''),
      }))
    : [],
}));
```

3. The `CollocationGroup` type now drives the return type — no other type annotation changes needed since `CollocationGroup` is imported from contracts.

4. Run `pnpm --filter @writebuddy/api typecheck` — should pass after Phase 1 is applied.
5. Validate cached/generated groups before returning or storing them so legacy `string[]` entries and malformed AI output cannot satisfy the new contract.

### Updated prompt snippet (both tasks)

```
Quy tắc:
- 5-6 groups, mỗi group 4-6 items
- items là mảng object JSON: {"phrase": "English collocation (2-5 từ)", "meaning": "nghĩa tiếng Việt ngắn gọn (≤5 từ)"}
- category là tiếng Việt mô tả mục đích sử dụng

Trả về JSON: {"groups": [{"category": "...", "items": [{"phrase": "...", "meaning": "..."}]}]}
```

## Success Criteria

- [x] AI prompt requests `{ phrase, meaning }` objects for each item
- [x] Parser maps raw AI response to `CollocationItem[]` shape
- [x] Typecheck passes for the API package
- [x] Existing cached `collocationSuggestions` in MongoDB (old `string[]` format) are rejected by the API cache guard and regenerated instead of being returned as valid new-contract data
