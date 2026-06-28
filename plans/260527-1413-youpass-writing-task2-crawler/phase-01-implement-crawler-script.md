---
phase: 1
title: "Implement crawler script"
status: pending
priority: P2
effort: "30m"
dependencies: []
---

# Phase 1: Implement crawler script

## Overview

Create `crawl-youpass-task2.ts` mirroring the Task 1 crawler structure but adapted for Task 2 essay-type questions with topic extraction.

## Requirements

- Functional: Paginate through all ~445 Task 2 questions, extract essay type + topic from tags, output importer-compatible JSON
- Non-functional: 500ms delay between pages, graceful error on HTTP failures

## Architecture

Same pattern as `crawl-youpass-task1.ts`:
1. Build paginated URL with `writing_task_type=2`
2. Fetch all pages sequentially with delay
3. Map each item to importer record format
4. Write JSON to output file

Key difference: Task 2 has no graph fields. Instead, extract `type` (essay type) and `topic` from tag codes.

## Related Code Files

- Create: `apps/api/src/writing-question-crawler/crawl-youpass-task2.ts`
- Reference: `apps/api/src/writing-question-crawler/crawl-youpass-task1.ts`

## Implementation Steps

1. Create `crawl-youpass-task2.ts` with constants:
   - `SOURCE_URL_PREFIX = 'https://youpass.vn/luyen-thi/ielts/writing/task-2'`
   - `writing_task_type=2` in query params
2. Define `TAG_CODE_TO_ESSAY_TYPE` mapping:
   ```typescript
   const TAG_CODE_TO_ESSAY_TYPE: Record<string, string> = {
     'AGREE-DISAGREE': 'agree or disagree',
     'DISSCUSSION': 'discussion',
     'CAUSES-EFFECTS-SOLUTIONS': 'causes, problems and solutions',
     'ADVANTAGES-DISADVANTAGES': 'advantages and disadvantages',
     'TWO-PART': 'two-part question',
     'POSITIVE-NEGATIVE': 'positive or negative development',
   };
   ```
3. Define `TAG_CODE_TO_TOPIC` mapping:
   ```typescript
   const TAG_CODE_TO_TOPIC: Record<string, string> = {
     'SOCIETY-CULTURE': 'society and culture',
     'ENVIRONMENT': 'environment',
     'WORK-CAREERS': 'work and careers',
     'GOVERNMENT-CRIMINAL-JUSTICE': 'government and criminal justice',
     'ECONOMICS': 'economics',
     'EDUCATION': 'education',
     'HEALTH': 'health',
   };
   ```
4. Implement `extractEssayType(tags)` — first matching tag code from essay type map
5. Implement `extractTopic(tags)` — first matching tag code from topic map
6. Implement `mapToImporterRecord(item)` returning:
   ```typescript
   {
     title: cleanTitle(item.title),
     prompt: item.questions[0]?.title ?? '',
     type: extractEssayType(item.tags),
     topic: extractTopic(item.tags),
     task: 'task2',
     imageUrl: item.thumbnail ? `${CMS_ASSET_URL}/${item.thumbnail}` : undefined,
     sourceUrl: `${SOURCE_URL_PREFIX}/${item.id}`,
     tags: item.tags.map(t => t.title),
   }
   ```
   Note: `task` must be `'task2'` (not `'Task 2'`) to match importer's `z.enum(['task1', 'task2'])`.
   Note: `topic` is an extra field not in the normalized schema but passes through via `rawPayload`.
7. Export `crawlYoupassTask2(output: string): Promise<void>` with same pagination logic as Task 1

## Success Criteria

- [ ] File compiles without errors
- [ ] Exports `crawlYoupassTask2` function
- [ ] Uses `writing_task_type=2` in API query
- [ ] Extracts essay type from tags (not graph type)
- [ ] Extracts topic from tags
- [ ] Output JSON matches importer schema with `task: 'task2'`

## Risk Assessment

- API may add new essay type or topic tags in future → `extractEssayType`/`extractTopic` return `'unknown'` as fallback (same pattern as Task 1)
