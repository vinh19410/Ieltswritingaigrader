# YouPass Writing Task 1 Crawler

## Status: in-progress

## Summary

Crawl IELTS Writing Task 1 questions from youpass.vn public API and output JSON compatible with the existing writing-question importer CLI.

## Approach

Direct HTTP calls to `api.youpass.vn/v1/quizzes` — no browser automation needed since the API is public and unauthenticated.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | Implement crawler script | pending |
| 2 | Add package.json script entry | pending |
| 3 | Test dry-run | pending |

## Key Details

- **API endpoint:** `GET https://api.youpass.vn/v1/quizzes?page_size=20&page={n}&types=7&status=published&is_test=true&quiz_types=3&writing_task_type=1&sort=practice_listing_priority.desc,date_created.desc&submitted_status=2`
- **Total questions:** ~317 across 16 pages
- **Output format:** JSON matching existing importer schema (`{ records: [...] }`)
- **Image URL pattern:** `https://cms.youpass.vn/assets/{thumbnail_uuid}`
- **Source URL pattern:** `https://youpass.vn/luyen-thi/ielts/writing/task-1/{id}`
- **Tag code → type mapping:** `TABLE` → table, `LINE_CHART` → line chart, `BAR_CHART` → bar chart, `PIE_CHART` → pie chart, `MAP` → map, `PROCESS` → process, `MIXED` → mixed

## Files

- `apps/api/src/writing-question-crawler/crawl-youpass-task1.ts` — main script
- `apps/api/package.json` — add `crawl:youpass-task1` script entry
