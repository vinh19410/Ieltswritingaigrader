# Debug — Manual crawl YouPass fail HTTP 403 → FIX endpoint

**Date**: 2026-08-09 11:36 (resolved 11:45)
**Trigger**: Admin bấm "Quét thủ công" → run `failed`, error `YouPass trả HTTP 403 ở trang 1`.
**Component**: `apps/api/src/writing-question-crawler/crawl-youpass.ts`
**Status**: RESOLVED

## Root Cause (đã chứng minh empiric)

**YouPass đổi API.** Endpoint cũ code đang gọi — `https://api.youpass.vn/v1/quizzes?...` (query params) — đã bị bỏ/chặn, trả Cloudflare 403 block page. Endpoint public mới đang sống: `https://api.youpass.vn/v1/public/quizzes/list/{types}/{quiz_types}/{page}/{is_test}/{writing_task_type}/null/null/null`.

Không phải chuyện header/Cloudflare-bot-detection như giả thuyết đầu. Bằng chứng cô lập:

| Test | Endpoint | Header | Kết quả |
|---|---|---|---|
| Endpoint mới | `/v1/public/quizzes/list/...` | **không header** | **200 + JSON data** |
| Endpoint mới | `/v1/public/quizzes/list/...` | chỉ UA | 200 |
| Endpoint cũ | `/v1/quizzes?...` | **full browser header** | **403 Cloudflare block** |

→ Endpoint mới chạy kể cả fetch trần. Fix = đổi cách build URL, KHÔNG cần giả mạo header hay bypass Cloudflare.

## Giải mã path params endpoint mới

`list/{types}/{quiz_types}/{page}/{is_test}/{writing_task_type}/{f1}/{f2}/{f3}`
- `types=7`, `quiz_types=3`, `is_test=true` — cố định (giống request của site).
- seg3 = **page** (1-based). seg5 = **writing_task_type** (`1`=task1, `2`=task2).
- 3 slot cuối = filter phụ, giữ `null`. `page_size` cố định 20 (server).
- task1: total 380 (19 trang). task2: total 506 (26 trang). Response shape tương thích hoàn toàn với `YouPassQuizItem` cũ (`id/title/thumbnail/tags[]/questions[0].title`).

## Fix

`crawl-youpass.ts`:
- `BASE_URL` → `https://api.youpass.vn/v1/public/quizzes/list`.
- `buildPageUrl(page, writingTaskType)` → `${BASE_URL}/7/3/${page}/true/${writingTaskType}/null/null/null` (bỏ `URLSearchParams`).
- `mapToImporterRecord`, retry/fail-loud (fetch-json-with-retry.ts) giữ nguyên — vẫn hữu ích làm defense nếu YouPass bật Cloudflare thật sau này.

`crawl-writing-questions.service.test.ts`: stub `fetch` parse `writing_task_type` từ path segment thay vì `searchParams` (theo URL mới).

## Verify

- typecheck: OK.
- unit `crawl-youpass.test.ts`: 9/9 pass.
- full crawler suite: 27/27 pass.
- **End-to-end thật** (fetch endpoint live): task1 → 380 records, task2 → 506 records, mapping đầy đủ (type/task/imageUrl/sourceUrl/tags).

## Ghi nhận (pre-existing, ngoài scope fix này)

- 2/380 record task1 thiếu title/prompt (item không có `questions[0]`) — importer đã đếm invalid/skip, không phải hồi quy.
- Một số item task2 `topic="unknown"` do `TAG_CODE_TO_TOPIC` chưa cover hết code (vd `SCIENCE-TECHNOLOGY`) — hành vi fallback sẵn có.
- `cleanTitle` không strip prefix `[IELTS INSIGHTS ...]` (chỉ strip `[YouPass Collect]`/`[dd/mm]`) — sẵn có.

## Unresolved questions

1. Có muốn mở rộng `TAG_CODE_TO_TOPIC` + `cleanTitle` để cover các tag/prefix mới (`SCIENCE-TECHNOLOGY`, `[IELTS INSIGHTS ...]`) không? (fix nhỏ, tách issue)
2. Có cần fetch trực tiếp trước khi ship để chốt, rồi merge vào `develop` qua PR như convention không?
3. YouPass có thể lại đổi API bất kỳ lúc nào — có muốn thêm health-check/alert định kỳ cho endpoint crawl không?
