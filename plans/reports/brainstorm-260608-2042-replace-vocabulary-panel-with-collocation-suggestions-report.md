# Brainstorm Report: Thay Vocabulary Panel → Collocation Suggestions Panel

## Problem Statement

`VocabularyPanel` (right panel trong màn hình làm bài) là dictionary lookup thụ động. User phải tự nghĩ từ muốn tra, gõ, nhấn nút — ngắt mạch viết bài. Với IELTS writing, học sinh cần **gợi ý đầu vào theo topic**, không tra từ điển.

## Requirements

- **Expected output:** `CollocationSuggestionsPanel` thay thế hoàn toàn `VocabularyPanel` trong `EssaySubmission.tsx`
- **Acceptance criteria:**
  - Auto-load collocations khi question thay đổi (không cần user nhập gì)
  - Click chip → copy to clipboard + toast xác nhận
  - Loading skeleton khi đang fetch
  - Fallback collocations chung khi không có question
- **Scope OUT:** tra từ thủ công bỏ hoàn toàn, không insert vào essay, không detect paragraph context
- **Constraints:** React + TanStack Query, NestJS API, pattern giống `WritingGuidePanel`

## Evaluated Approaches

| Option | Pros | Cons |
|--------|------|------|
| Auto collocations theo topic | Zero friction, AI-powered, on-brand | Cần endpoint mới |
| Tabbed (collocations + tra từ) | Giữ fallback | Phức tạp hơn cần thiết |
| Hybrid (collocations + ô tìm nhỏ) | Linh hoạt | YAGNI — user không cần tra từ khi đã có suggestions |

## Final Decision

**Option 1: Thay hoàn toàn bằng collocation suggestions theo topic.**

Lý do: pattern infrastructure đã có sẵn (`writingGuideQueryOptions` + AI endpoint), YAGNI loại bỏ tra từ thủ công, UX tốt hơn rõ rệt.

## Files Affected

**Xóa/viết lại:**
- `apps/web/src/app/components/essay-submission/vocabulary-panel.tsx` → viết lại thành `collocation-suggestions-panel.tsx`
- `apps/web/src/app/components/essay-submission/vocabulary-result-display.tsx` → xóa

**Sửa:**
- `apps/web/src/app/components/EssaySubmission.tsx` → import panel mới, truyền `question` prop, đổi header title
- `apps/web/src/app/server-state-query-options.ts` → thêm `collocationSuggestionsQueryOptions`
- `apps/web/src/app/api-client.ts` → thêm API call mới

**API:**
- `apps/api/src/` → endpoint mới `GET /collocations?questionId=xxx`
- `packages/contracts/src/` → types mới cho collocation response

## Implementation Considerations

- Reuse `writingGuideQueryOptions` pattern (staleTime, enabled logic)
- Collocation response shape: `{ groups: [{ category: string; items: string[] }] }`
- Copy to clipboard: Web Clipboard API + `sonner` toast (đã có trong project)
- Fallback: static collocations chung theo task1/task2 khi không có questionId

## Success Metrics

- Right panel load collocations ngay khi chọn đề bài, không cần interaction
- Click chip → clipboard + toast trong < 100ms
- Không còn code path nào gọi `lookupVocabulary` API

## Next Steps

→ `/ck:plan` implementation
