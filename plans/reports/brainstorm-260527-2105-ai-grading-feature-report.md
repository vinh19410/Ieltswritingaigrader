# Brainstorm Report: AI Grading Feature

## Problem Statement
User đã nhập essay content và bấm nút chấm điểm → cần gọi AI thật để chấm điểm thay vì mock data client-side.

## Requirements
- **Persist**: Lưu bài viết + kết quả vào MongoDB (2 collections mới: `essays`, `grading_results`)
- **Model**: gpt-5.4-mini (consistent với writing guide pattern)
- **Output**: Giữ nguyên GradingResult interface frontend đang render
- **Language**: Criteria names English, feedback/suggestions tiếng Việt
- **Response format**: JSON structured output via OpenAI JSON mode

## Agreed Solution

### Flow
```
User bấm "Chấm điểm" → Frontend POST /grading → API validate →
Save essay to MongoDB → Call OpenAI → Parse structured response →
Save grading result → Return GradingResponse → Frontend render results
```

### Backend (apps/api)
1. New MongoDB collection `essays` — lưu submission (content, question ref, task type, timestamp)
2. New MongoDB collection `grading_results` — lưu kết quả (essay ref, scores, feedback, model used, timestamp)
3. `GradingService` — orchestrate: save essay → call AI → parse → save result → return
4. `GradingPromptBuilder` — build prompt theo task type (Task 1 vs Task 2 criteria khác nhau)
5. Update `GradingController` — replace placeholder với real logic

### Frontend (apps/web)
1. `api-client.ts` — thêm `submitForGrading()` gọi `POST /grading`
2. `app-shell.tsx` — thay `generateMockGrading()` bằng real API call
3. Loading state — spinner khi đợi AI response (5-15s)

### Contracts (packages/contracts)
- Cập nhật `GradingResponse` schema khớp với frontend `GradingResult` interface

### Prompt Strategy
- System prompt: IELTS examiner role, scoring rubric per band level
- User prompt: question + essay content
- Response: JSON structured (Zod validated)
- Language: Vietnamese feedback, English criteria names

## Risks & Mitigations
| Risk | Mitigation |
|------|-----------|
| AI response chậm (5-15s) | Loading state + timeout 30s |
| AI trả format sai | Zod validation + fallback error |
| Cost per request | gpt-5.4-mini ~$0.01/req, acceptable |

## Next Steps
→ `/ck:plan` to create detailed implementation phases
