---
phase: 1
title: "Contract Schema + Version"
status: completed
priority: P1
effort: "0.5d"
dependencies: []
---

# Phase 1: Contract Schema + Version

## Overview

Định nghĩa contract guide đa hình (discriminated union theo `kind`) trong `packages/contracts`, thêm `GUIDE_SCHEMA_VERSION`, và zod schema để validate output AI. Giữ shape cũ dưới dạng `generic` (đường lùi + Task 1 + fallback).

## Requirements

- Functional: WritingGuideResponse chứa `sections: GuideSection[]` với các `kind`: `intro`, `body`, `conclusion`, `paraphrasing`, `generic`. Thêm `version?: string`.
- Functional: zod schema validate được từng kind; export cả type + schema.
- Non-functional: KHÔNG breaking runtime — FE/API build cùng release; `generic` giữ nguyên `{title, content, items?}` cũ.

## Architecture

File: `packages/contracts/src/writing-question-contracts.ts` (hiện chứa `WritingGuideItem/Section/Response` dạng interface phẳng — dòng 53-68). Chuyển sang zod (đồng bộ pattern `collocation-contracts.ts`, `sample-essay-contracts.ts`).

Discriminated union (tiếng Anh field, gọn cho AI):

```ts
// collocation nhúng: KHÔNG IPA lần này (quyết định brainstorm)
const guideCollocationSchema = z.object({ phrase: z.string(), meaning: z.string() })

const introSectionSchema = z.object({
  kind: z.literal('intro'),
  paraphraseHint: z.string(), // gợi ý paraphrase đề (Câu 1)
  thesisHint: z.string(),     // gợi ý thesis trả lời câu hỏi (Câu 2)
})

const bodyIdeaSchema = z.object({
  idea: z.string(), explain: z.string(), example: z.string(), effect: z.string(),
})
const bodySectionSchema = z.object({
  kind: z.literal('body'),
  title: z.string(),            // "Body 1" / "Body 2"
  topicSentence: z.string(),
  ideas: z.array(bodyIdeaSchema).min(1).max(2),
  connector: z.enum(['and', 'or']).optional(), // Or/And giữa 2 idea
  collocations: z.array(guideCollocationSchema).max(6).default([]),
})

const conclusionSectionSchema = z.object({
  kind: z.literal('conclusion'),
  summary: z.string(),  // tóm tắt luận điểm
  restate: z.string(),  // khẳng định lại quan điểm
})

const paraphrasingSectionSchema = z.object({
  kind: z.literal('paraphrasing'),
  chains: z.array(z.array(z.string()).min(2)).min(1), // vd ["People talk loudly","It's distracting","I get distracted","I can't finish my book"]
})

// đường lùi + Task 1 + fallback tĩnh (shape cũ)
const genericSectionSchema = z.object({
  kind: z.literal('generic'),
  title: z.string(),
  content: z.string(),
  items: z.array(z.object({ label: z.string(), text: z.string() })).optional(),
})

export const guideSectionSchema = z.discriminatedUnion('kind', [
  introSectionSchema, bodySectionSchema, conclusionSectionSchema,
  paraphrasingSectionSchema, genericSectionSchema,
])

export const writingGuideResponseSchema = z.object({
  questionId: z.string(),
  sections: z.array(guideSectionSchema),
  generatedAt: z.string(),
  version: z.string().optional(),
})
```

`GUIDE_SCHEMA_VERSION`: đặt const ở `packages/contracts` (vd `writing-question-contracts.ts`) để cả API + prewarm import chung. Giá trị khởi tạo vd `'2026-08-14-v1'`. Bump khi đổi shape/prompt.

## Related Code Files

- Modify: `packages/contracts/src/writing-question-contracts.ts` — thay interface phẳng `WritingGuideItem/Section/Response` bằng zod discriminated union + export `GUIDE_SCHEMA_VERSION`.
- Verify: `packages/contracts/src/index.ts` (đã `export * from './writing-question-contracts.js'`) — không cần đổi.
- Create: `packages/contracts/src/writing-question-contracts.test.ts` (nếu chưa có test tương ứng) — test parse từng kind + reject kind lạ.

## Implementation Steps

1. Thêm zod schemas ở trên; export `GuideSection`, `WritingGuideResponse` (từ `z.infer`), `guideSectionSchema`, `writingGuideResponseSchema`, `GUIDE_SCHEMA_VERSION`.
2. Xóa interface phẳng cũ; đảm bảo mọi import cũ (`WritingGuideSection`, `WritingGuideItem`, `WritingGuideResponse`) vẫn resolve (giữ tên type export).
3. Viết test zod: mỗi kind parse ok; missing field fail; `kind` lạ fail.
4. `pnpm --filter @writebuddy/contracts build` + typecheck để lộ mọi call-site vỡ (sẽ sửa ở P2/P3).

## Success Criteria

- [ ] Contracts build + typecheck xanh.
- [ ] Test zod cho 5 kind pass; reject kind lạ + field thiếu.
- [ ] `GUIDE_SCHEMA_VERSION` export được, import từ API OK.

## Risk Assessment

- **Rủi ro:** đổi từ interface phẳng sang union làm vỡ call-site cũ (writing-guide.service, writing-guide-panel). **Tín hiệu:** typecheck đỏ ở 4 file FE + service. **Phản ứng:** đó là scope P2/P3 — sửa theo, không rollback contract. Giữ `generic` = shape cũ để migration mượt.
- **Assumption:** không có client cũ ngoài monorepo giữ contract cũ (Turborepo cùng release). Nếu sai → cân nhắc endpoint `?v=2`. Confidence cao.
