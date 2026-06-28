---
phase: 3
title: "Feature Pages Strings"
status: completed
priority: P2
effort: "3d"
dependencies: [1]
---

# Phase 3: Feature Pages Strings

## Overview

Extract và dịch strings từ các trang chức năng chính: tracking, essay submission, submission history, grading results, question selection. Đây là phần bulk nhất của migration.

## Requirements

- Functional: Tất cả UI label, heading, button, status text trong feature pages dịch đúng
- Out of scope: AI grading feedback content (luôn tiếng Anh), IELTS question text

## Related Code Files

- Modify: `apps/web/src/app/components/ErrorTracking.tsx`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx`
- Modify: `apps/web/src/app/components/essay-submission/writing-guide-panel.tsx`
- Modify: `apps/web/src/app/components/essay-submission/vocabulary-panel.tsx`
- Modify: `apps/web/src/app/components/essay-submission/vocabulary-result-display.tsx`
- Modify: `apps/web/src/app/components/submission-history-list.tsx`
- Modify: `apps/web/src/app/components/submission-detail-view.tsx`
- Modify: `apps/web/src/app/components/GradingResults.tsx`
- Modify: `apps/web/src/app/components/question-selection.tsx`
- Modify: `apps/web/src/app/components/recent-attempts-inline.tsx`
- Modify: `apps/web/src/app/components/radial-score-display.tsx`
- Modify: `apps/web/src/routes/_app/leaderboard.tsx`
- Modify: `apps/web/src/i18n/locales/{en,vi}/tracking.json`
- Modify: `apps/web/src/i18n/locales/{en,vi}/submission.json`
- Modify: `apps/web/src/i18n/locales/{en,vi}/common.json`

## Implementation Steps

### A. tracking.json

```json
// en
{
  "title": "Error Tracking & Progress",
  "subtitle": "Monitor your recurring mistakes and improvement over time",
  "stats": {
    "overallProgress": "Overall Progress",
    "errorsFixed": "Errors Fixed",
    "targetBand": "Target Band",
    "essaysAnalyzed": "{{count}} Essays Analyzed",
    "fromStart": "{{value}} from start",
    "complete": "{{pct}}% complete"
  },
  "tabs": { "errors": "Error Breakdown", "progress": "Band Progress", "criteria": "By Criteria" },
  "charts": {
    "errorDistribution": "Error Distribution",
    "errorDistributionDesc": "Total errors by category",
    "errorCategories": "Error Categories",
    "errorCategoriesDesc": "Frequency and trends",
    "bandProgress": "Overall Band Score Progress",
    "bandProgressDesc": "Your improvement trajectory",
    "criteriaProgress": "Progress by Assessment Criteria",
    "criteriaProgressDesc": "Track improvement across all 4 IELTS criteria"
  },
  "nextSteps": {
    "title": "Next Steps",
    "focusOn": "Focus on {{category}}",
    "trendUp": "This error is trending up. Review your past submissions to improve.",
    "trendDown": "Good progress! Keep working on reducing this error further.",
    "trendStable": "This is your most common error. Focus on it in your next essay."
  },
  "empty": {
    "title": "No submissions yet",
    "desc": "Start practicing to see your progress. Submit your first essay to begin tracking your improvement."
  },
  "error": "Failed to load tracking data. Please try again later."
}

// vi
{
  "title": "Theo dõi lỗi & Tiến độ",
  "subtitle": "Theo dõi những lỗi thường xuyên mắc phải và sự tiến bộ theo thời gian",
  "stats": {
    "overallProgress": "Tiến độ tổng thể",
    "errorsFixed": "Lỗi đã sửa",
    "targetBand": "Band mục tiêu",
    "essaysAnalyzed": "{{count}} bài đã phân tích",
    "fromStart": "{{value}} so với ban đầu",
    "complete": "{{pct}}% hoàn thành"
  },
  "tabs": { "errors": "Phân tích lỗi", "progress": "Tiến độ Band", "criteria": "Theo tiêu chí" },
  "charts": {
    "errorDistribution": "Phân phối lỗi",
    "errorDistributionDesc": "Tổng lỗi theo danh mục",
    "errorCategories": "Danh mục lỗi",
    "errorCategoriesDesc": "Tần suất và xu hướng",
    "bandProgress": "Tiến độ điểm Band tổng thể",
    "bandProgressDesc": "Quỹ đạo cải thiện của bạn",
    "criteriaProgress": "Tiến độ theo tiêu chí đánh giá",
    "criteriaProgressDesc": "Theo dõi cải thiện trên cả 4 tiêu chí IELTS"
  },
  "nextSteps": {
    "title": "Bước tiếp theo",
    "focusOn": "Tập trung vào {{category}}",
    "trendUp": "Lỗi này đang tăng. Xem lại bài nộp trước để cải thiện.",
    "trendDown": "Tiến bộ tốt! Tiếp tục giảm lỗi này thêm.",
    "trendStable": "Đây là lỗi thường gặp nhất. Tập trung vào nó trong bài tiếp theo."
  },
  "empty": {
    "title": "Chưa có bài nộp",
    "desc": "Bắt đầu luyện tập để xem tiến độ. Nộp bài đầu tiên để bắt đầu theo dõi."
  },
  "error": "Không thể tải dữ liệu. Vui lòng thử lại sau."
}
```

### B. submission.json

```json
// en
{
  "essayPlaceholder": "Write your essay here...",
  "submit": "Submit Essay",
  "submitting": "Submitting...",
  "wordCount": "{{count}} words",
  "guide": { "title": "Writing Guide", "loading": "Loading guide..." },
  "vocabulary": { "title": "Vocabulary", "lookup": "Look up", "searching": "Searching..." },
  "history": {
    "title": "Submission History",
    "empty": "No submissions yet",
    "band": "Band {{score}}",
    "date": "Submitted {{date}}"
  },
  "grading": {
    "title": "Grading Results",
    "overall": "Overall Band",
    "criteria": {
      "taskResponse": "Task Response",
      "coherenceCohesion": "Coherence & Cohesion",
      "lexicalResource": "Lexical Resource",
      "grammaticalRange": "Grammatical Range & Accuracy"
    }
  },
  "toast": {
    "submitSuccess": "Essay submitted successfully!",
    "submitError": "Failed to submit essay. Please try again."
  }
}

// vi
{
  "essayPlaceholder": "Viết bài luận của bạn ở đây...",
  "submit": "Nộp bài",
  "submitting": "Đang nộp...",
  "wordCount": "{{count}} từ",
  "guide": { "title": "Hướng dẫn viết", "loading": "Đang tải..." },
  "vocabulary": { "title": "Từ vựng", "lookup": "Tra từ", "searching": "Đang tra..." },
  "history": {
    "title": "Lịch sử nộp bài",
    "empty": "Chưa có bài nộp",
    "band": "Band {{score}}",
    "date": "Nộp {{date}}"
  },
  "grading": {
    "title": "Kết quả chấm bài",
    "overall": "Band tổng thể",
    "criteria": {
      "taskResponse": "Task Response",
      "coherenceCohesion": "Coherence & Cohesion",
      "lexicalResource": "Lexical Resource",
      "grammaticalRange": "Grammatical Range & Accuracy"
    }
  },
  "toast": {
    "submitSuccess": "Nộp bài thành công!",
    "submitError": "Nộp bài thất bại. Vui lòng thử lại."
  }
}
```

**Note**: IELTS criteria names giữ nguyên tiếng Anh trong cả 2 locale — đây là thuật ngữ kỹ thuật chuẩn.

### C. Migration pattern

Với mỗi file trong danh sách:
1. Read file để identify hardcoded strings
2. Add `const { t } = useTranslation('submission')` hoặc `'tracking'` hoặc `'common'`
3. Replace strings với `t('key')`
4. Add keys vào JSON files

### D. Interpolation examples

```tsx
// Count
t('tracking:stats.essaysAnalyzed', { count: data.totalSubmissions })
// Dynamic
t('tracking:nextSteps.focusOn', { category: topError.category })
// Date — dùng date-fns (đã có trong deps)
import { format } from 'date-fns'
import { vi, enUS } from 'date-fns/locale'
const { i18n } = useTranslation()
format(new Date(date), 'dd/MM/yyyy', { locale: i18n.language === 'vi' ? vi : enUS })
```

## Success Criteria

- [ ] `/tracking` page hiển thị đúng ngôn ngữ
- [ ] EssaySubmission form labels đúng ngôn ngữ
- [ ] Submission history list đúng ngôn ngữ
- [ ] GradingResults labels đúng ngôn ngữ
- [ ] `pnpm --filter @writebuddy/web typecheck` passes

## Risk Assessment

- **IELTS criteria names**: Giữ nguyên EN trong cả 2 locale — không nhầm lẫn
- **date-fns locale**: đã có sẵn trong deps (`date-fns` v3.6.0), không cần install thêm
