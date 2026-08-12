---
title: "Phase 2: Fix historical Task 2 logic-analysis visibility"
status: todo
priority: P1
effort: "1.5h"
dependencies: [1]
---

# Phase 2: Fix historical Task 2 logic-analysis visibility

## Overview

Thêm placeholder card khi call-site biết chắc `task === 'task2'` và `logicAnalysis` thiếu/rỗng. Gate fail-closed: chỉ show placeholder khi task2 xác định, ngược lại giữ hành vi cũ (`return null`).

**Gated by Phase 1** — chỉ chạy nếu Phase 1 report CONFIRMED hypothesis. Nếu REJECTED, phase này bị skip và plan status chuyển BLOCKED.

## Requirements

- [ ] Phase 1 CONFIRMED root cause historical data
- [ ] Kongming go/no-go = GO
- [ ] Không thay đổi contract, API, persistence, validator
- [ ] Fail-closed cho task1 và task undefined

## Related Code Files

- Modify: `apps/web/src/app/components/grading-logic-analysis-section.tsx` — thêm `task` prop, thêm placeholder branch
- Modify: `apps/web/src/app/components/GradingResults.tsx` — pass `question?.task` xuống section
- Modify: `apps/web/src/i18n/locales/vi/common.json` — thêm `grading.logicAnalysis.historicalPlaceholder.{title,body}`
- Modify: `apps/web/src/i18n/locales/en/common.json` — thêm cùng key shape (English)

## Implementation Steps

1. **i18n keys (vi + en)** — thêm dưới `grading.logicAnalysis`:
   ```json
   // vi
   "historicalPlaceholder": {
     "body": "Bài này được chấm trước khi có tính năng Phân tích chuỗi lập luận. Các bài chấm sau này sẽ hiển thị phân tích chi tiết."
   }
   // en
   "historicalPlaceholder": {
     "body": "This essay was graded before the reasoning-chain analysis feature was available. Newer essays include a detailed chain analysis."
   }
   ```
   Copy chính xác chờ xác nhận open question #2; giữ title chung dùng key `grading.logicAnalysis.title` đã có = "Phân tích chuỗi lập luận".

2. **`grading-logic-analysis-section.tsx`** — thêm `task` prop optional + placeholder branch:
   ```tsx
   export function GradingLogicAnalysisSection({
     logicAnalysis,
     task,
   }: {
     logicAnalysis?: GradingResult["logicAnalysis"];
     task?: "task1" | "task2";
   }) {
     const { t } = useTranslation("common");
     const hasData = Array.isArray(logicAnalysis) && logicAnalysis.length > 0;

     // Fail-closed: chỉ render section (data hoặc placeholder) khi biết chắc task2.
     if (task !== "task2") {
       if (!hasData) return null;
       // Edge: data có nhưng task khác task2 — dữ liệu bất thường, vẫn render như hành vi cũ
       // để không mất data đã tồn tại (task1 lịch sử enforcement chưa strip).
     }

     return (
       <section className="space-y-3 pt-2">
         <CardTitle className="text-lg">{t("grading.logicAnalysis.title")}</CardTitle>
         {hasData ? (
           <div className="space-y-3">
             {logicAnalysis!.map((item, index) => (
               <LogicAnalysisCard key={`logic-${index}`} item={item} index={index} />
             ))}
           </div>
         ) : (
           <Card>
             <CardContent className="p-4 text-sm text-muted-foreground leading-relaxed">
               {t("grading.logicAnalysis.historicalPlaceholder.body")}
             </CardContent>
           </Card>
         )}
       </section>
     );
   }
   ```

3. **`GradingResults.tsx:191`** — pass `task`:
   ```tsx
   <GradingLogicAnalysisSection
     logicAnalysis={result.logicAnalysis}
     task={question?.task}
   />
   ```

4. **Verify no design token drift** — placeholder dùng `Card` + `CardContent` + `text-muted-foreground` (đã có trong project), không thêm shadcn/ui component mới, không đổi `docs/design-guidelines.md`.

5. **Typecheck + lint local:**
   ```bash
   pnpm --filter @writebuddy/web typecheck
   pnpm --filter @writebuddy/web lint
   ```

## Todo

- [ ] i18n vi + en keys thêm dưới `grading.logicAnalysis`
- [ ] `grading-logic-analysis-section.tsx` accept `task` prop + placeholder branch fail-closed
- [ ] `GradingResults.tsx` pass `question?.task`
- [ ] `pnpm --filter @writebuddy/web typecheck` pass
- [ ] `pnpm --filter @writebuddy/web lint` pass (nếu có script)
- [ ] Local dev: mở historical Task 2 submission (từ Phase 1 probe 2) → thấy placeholder

## Success Criteria

- [ ] Historical Task 2 submission (user + admin surface): placeholder card hiển thị với title + body
- [ ] Task 2 submission mới: 3-cột logic-chain render không thay đổi
- [ ] Task 1 submission: KHÔNG có placeholder
- [ ] `question?.task` undefined: KHÔNG có placeholder (fail-closed)
- [ ] Không edit `packages/contracts/`, `apps/api/`
- [ ] Không edit shared submission service, không đụng Full Test embedded
- [ ] Typecheck + lint pass

## Rollback

Toàn bộ change ở frontend, không có DB/API/contract state. Rollback = revert 4 file.
