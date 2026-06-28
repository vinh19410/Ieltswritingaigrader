---
phase: 2
title: "Frontend UI"
status: completed
priority: P2
dependencies: [1]
---

# Phase 2: Frontend UI

## Overview

Add sample essay toggle to `EssaySubmission`. Switch is hidden in revision mode (`?revise=true`). On toggle ON, fetch sample essay lazily from the new endpoint; show loading state during first-time AI generation. On toggle OFF, restore user's snapshot.

## Related Code Files

- Modify: `apps/web/src/app/api-client.ts`
- Modify: `apps/web/src/app/server-state-query-options.ts`
- Modify: `apps/web/src/app/components/essay-submission/structured-essay-form.tsx`
- Modify: `apps/web/src/app/components/EssaySubmission.tsx`
- Modify: `apps/web/src/i18n/locales/en/submission.json`
- Modify: `apps/web/src/i18n/locales/vi/submission.json`

## Architecture

```
EssaySubmission (receives isRevision prop or reads from route search)
  isSampleMode: boolean
  isFetchingSample: boolean
  userSectionsSnapshot: useRef<EssaySection[]>

  Switch visible when: selectedQuestion !== null && !isRevision
  Toggle ON:
    1. snapshot current sections
    2. set isFetchingSample = true
    3. fetch GET /writing-questions/:id/sample-essay
    4. merge response.sections into EssaySection[]
    5. set isFetchingSample = false, isSampleMode = true
  Toggle OFF:
    1. restore snapshot
    2. setIsSampleMode(false)

  Question change (existing useEffect) → reset isSampleMode = false, clear snapshot

  StructuredEssayForm
    readOnly?: boolean → Textarea disabled={readOnly}
    sections prop contains sample content when isSampleMode
```

### WritingQuestion interface
No change needed — `sampleSections` is NOT added to this interface. Sample data comes from separate API call.

### Section merge logic
```ts
getDefaultSections(taskType).map(defaultSection => {
  const sample = apiResponse.sections.find(s => s.id === defaultSection.id);
  return { ...defaultSection, content: sample?.content ?? '' };
})
```
Rebuild from `getDefaultSections` (preserves label/placeholder), fill content from API.

## Implementation Steps

1. **`api-client.ts`** — add fetch function:
   ```ts
   export async function fetchSampleEssay(
     questionId: string,
     options: FetchOptions = {}
   ): Promise<SampleEssayResponse> {
     return apiFetch(`/writing-questions/${questionId}/sample-essay`, options);
   }
   ```
   Import `SampleEssayResponse` from `@writebuddy/contracts`.

2. **`server-state-query-options.ts`** — add query options:
   ```ts
   export function sampleEssayQueryOptions(questionId: string) {
     return queryOptions({
       queryKey: ['sample-essay', questionId] as const,
       queryFn: ({ signal }) => fetchSampleEssay(questionId, { signal }),
       retry: false,
       staleTime: Infinity, // cached forever once generated
       enabled: false,      // manual trigger only
     });
   }
   ```

3. **`structured-essay-form.tsx`** — add `readOnly?: boolean` prop:
   ```tsx
   interface StructuredEssayFormProps {
     taskType: "task1" | "task2";
     sections: EssaySection[];
     onChange: (sections: EssaySection[]) => void;
     readOnly?: boolean;
   }
   ```
   Pass to `<Textarea>`:
   ```tsx
   <Textarea
     ...
     disabled={readOnly}
     className="min-h-[100px] max-h-[300px] resize-y overflow-y-auto text-sm disabled:opacity-80 disabled:cursor-default disabled:bg-muted/30"
   />
   ```

4. **`EssaySubmission.tsx`** — receive `isRevision` prop and add toggle logic:

   Add to props interface:
   ```ts
   isRevision?: boolean;
   ```

   Add state + query:
   ```tsx
   const [isSampleMode, setIsSampleMode] = useState(false);
   const userSectionsSnapshot = useRef<EssaySection[]>([]);
   const queryClient = useQueryClient();

   const showSampleSwitch = Boolean(selectedQuestion && !isRevision);
   ```

   Add toggle handler:
   ```tsx
   const handleSampleToggle = async (on: boolean) => {
     if (!selectedQuestion) return;
     if (on) {
       userSectionsSnapshot.current = sections;
       try {
         const data = await queryClient.fetchQuery(
           sampleEssayQueryOptions(selectedQuestion.id)
         );
         const filled = getDefaultSections(taskType).map((s) => {
           const sample = data.sections.find((ss) => ss.id === s.id);
           return { ...s, content: sample?.content ?? '' };
         });
         setSections(filled);
         setIsSampleMode(true);
       } catch {
         toast.error(t('sampleFetchError'));
         // snapshot already saved, restore on error
       }
     } else {
       setSections(userSectionsSnapshot.current);
       setIsSampleMode(false);
     }
   };
   ```

   Reset on question change — in existing `useEffect([selectedQuestion?.id])`:
   ```tsx
   setIsSampleMode(false);
   userSectionsSnapshot.current = [];
   ```

   Switch in top bar (after task type selectors):
   ```tsx
   {showSampleSwitch && (
     <div className="flex items-center gap-2 border-l pl-3">
       <Switch
         id="sample-mode"
         checked={isSampleMode}
         onCheckedChange={handleSampleToggle}
       />
       <label htmlFor="sample-mode" className="text-xs text-muted-foreground cursor-pointer select-none">
         {t('sampleMode')}
       </label>
     </div>
   )}
   ```

   Pass `readOnly` to form and disable submit:
   ```tsx
   <StructuredEssayForm ... readOnly={isSampleMode} />
   // submit button:
   disabled={isGrading || isSampleMode || totalWords < 50 || !question.trim()}
   ```

5. **`submit.$questionId.tsx`** — pass `isRevision` to `EssaySubmission`:
   ```tsx
   <EssaySubmission
     selectedQuestion={selectedQuestion}
     isGrading={isPending}
     onSubmit={submit}
     initialSections={revise ? (revisionSections ?? undefined) : undefined}
     isRevision={revise}
   />
   ```
   Also pass to `CustomSubmitView` (always `isRevision={false}`).

6. **i18n** — add to `en/submission.json` and `vi/submission.json`:
   ```json
   "sampleMode": "Model answer",
   "sampleFetchError": "Failed to load model answer. Please try again."
   ```
   Vietnamese: `"sampleMode": "Bài mẫu"`, `"sampleFetchError": "Không tải được bài mẫu. Vui lòng thử lại."`

7. **Loading state** — `queryClient.fetchQuery` is async; React will suspend or block in the handler. While fetching, the switch stays checked but sections aren't filled yet. Show a subtle inline spinner on the switch label using `isFetching` state:
   ```tsx
   const [isFetchingSample, setIsFetchingSample] = useState(false);
   // in handleSampleToggle: setIsFetchingSample(true) → await → setIsFetchingSample(false)
   ```
   Disable switch while fetching to prevent double-clicks.

8. **Build check**:
   ```bash
   cd apps/web && pnpm typecheck
   ```

## Success Criteria

- [x] Switch renders for preselected question, hidden for custom question and revision mode
- [x] Toggle ON triggers API fetch with loading indicator
- [x] After fetch, sections filled with sample content, inputs read-only
- [x] Toggle OFF restores user's exact draft
- [x] Error during fetch shows toast, switch reverts to OFF
- [x] Submit button disabled in sample mode
- [x] Changing question resets switch to OFF
- [x] TypeScript typecheck passes

## Completion Notes

- Added lazy `sampleEssayQueryOptions` and `fetchSampleEssay` client helper.
- Added model-answer switch with draft snapshot restore, stale response guard, and full-test opt-out.
- Kept model-answer content selectable with `readOnly` textareas rather than disabled textareas.
- Verified with `pnpm --filter @writebuddy/web typecheck` and root `pnpm run check`.

## Risk Assessment

- `queryClient.fetchQuery` in an event handler requires `useQueryClient()` import — already present in `submit.$questionId.tsx` but not in `EssaySubmission.tsx`; add it
- First-request delay ~3-5s: disable switch during fetch to prevent double-trigger
- `revise` search param is read in `submit.$questionId.tsx` but not passed down to `EssaySubmission`; this step must be added explicitly
