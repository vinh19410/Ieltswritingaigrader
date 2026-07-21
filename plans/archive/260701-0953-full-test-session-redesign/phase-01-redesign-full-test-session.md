---
phase: 1
title: "Redesign full-test-session"
status: completed
priority: P1
dependencies: []
---

# Phase 1: Redesign full-test-session

## Overview

Rewrite `apps/web/src/app/components/full-test-session.tsx` to produce an exam-like split layout.
Remove the `EssaySubmission` component dependency entirely. Replace structured sections with a
plain `string` state per task. Add bottom tab bar for Task 1 / Task 2 switching.

## Layout Target

```
┌─────────────────────────────────────────────────────┐
│ Full Test · Task 1          [Timer]                 │  ← top header (unchanged)
├──────────────────────┬──────────────────────────────┤
│  LEFT PANEL          │  RIGHT PANEL                 │
│  (question prompt,   │  <textarea>                  │
│   read-only,         │  (full height, no sections)  │
│   scrollable)        │                              │
│                      │  Word count: 123 words       │
├──────────────────────┴──────────────────────────────┤
│  [Task 1]  [Task 2]                 [Submit All]    │  ← bottom tab bar
└─────────────────────────────────────────────────────┘
```

The resize handle sits between left and right panels (drag left-right).

## Related Code Files

- Modify: `apps/web/src/app/components/full-test-session.tsx`
- Read for context: `apps/web/src/app/components/ui/resizable.tsx` (already used in EssaySubmission)

## Implementation Steps

### 1. Remove old dependencies

Remove imports that are no longer needed:
- `EssaySubmission` from `"./EssaySubmission"`
- `getDefaultSections`, `EssaySection` from `"./essay-submission/structured-essay-form"`
- `StepForward`, `ArrowLeft` from lucide-react (replaced by tab UI)

### 2. Add new imports

```ts
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "./ui/resizable";
import { Textarea } from "./ui/textarea";
import { useMediaQuery } from "../hooks/use-media-query";
```

### 3. Replace section state with plain string state

```ts
// Before
const [task1Sections, setTask1Sections] = useState(() => getDefaultSections("task1"));
const [task2Sections, setTask2Sections] = useState(() => getDefaultSections("task2"));

// After
const [activeTask, setActiveTask] = useState<"task1" | "task2">("task1");
const [task1Essay, setTask1Essay] = useState("");
const [task2Essay, setTask2Essay] = useState("");
```

Remove `step` state (was "task1" | "task2" | "submitting") — replace with `activeTask` for tabs,
and a separate `isSubmitting` boolean.

### 4. Simplify submit payload

```ts
function buildPayload(question: WritingQuestion, content: string): EssaySubmissionPayload {
  return {
    task: question.task,
    type: question.type as EssayType,
    question: question.prompt,
    questionId: question.id,
    content: content.trim(),
  };
}
```

Update `submitFullTest` to use `task1Essay` / `task2Essay` strings directly instead of sections.

### 5. Remove handleNextTask / handleBackToTask1

These handlers are replaced by the tab buttons.

### 6. Build new JSX layout

In the component body, derive responsive direction:
```ts
const isLg = useMediaQuery("(min-width: 1024px)");
```

```tsx
return (
  <div className="flex min-h-0 flex-1 flex-col">
    {/* Top header — keep as-is */}
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div>
        <p className="text-sm font-medium text-muted-foreground">{t("fullTest.badge")}</p>
        <h1 className="text-xl font-semibold">
          {activeTask === "task1" ? t("fullTest.setup.task1Label") : t("fullTest.setup.task2Label")}
        </h1>
      </div>
      <FullTestCountdownTimer ... />
    </div>

    {/* Submitting overlay — keep as-is */}
    {isSubmitting && ( ... )}

    {/* Split panels — direction responsive: horizontal on lg+, vertical on smaller */}
    {!isSubmitting && (
      <ResizablePanelGroup direction={isLg ? "horizontal" : "vertical"} className="min-h-0 flex-1">
        {/* Left: question prompt + optional Task 1 image */}
        <ResizablePanel defaultSize={45} minSize={25}>
          <div className="h-full overflow-y-auto p-4 md:p-6 space-y-4">
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {activeQuestion.prompt}
            </p>
            {activeQuestion.imageUrl && (
              <img
                src={activeQuestion.imageUrl}
                alt="Task 1 diagram"
                className="max-w-full rounded border"
              />
            )}
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Right: textarea + word count */}
        <ResizablePanel defaultSize={55} minSize={30}>
          <div className="flex h-full flex-col gap-2 p-4 md:p-6">
            <Textarea
              aria-label={`${activeTaskLabel} ${t("fullTest.session.essayPlaceholder")}`}
              className="field-sizing-fixed min-h-0 flex-1 resize-none leading-relaxed"
              placeholder={t("fullTest.session.essayPlaceholder")}
              value={activeTask === "task1" ? task1Essay : task2Essay}
              onChange={(e) =>
                activeTask === "task1"
                  ? setTask1Essay(e.target.value)
                  : setTask2Essay(e.target.value)
              }
            />
            <p className="text-right text-xs text-muted-foreground">
              {t("customQuestion.wordCount", { count: wordCount })}
            </p>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    )}

    {/* Bottom task switcher */}
    {!isSubmitting && (
      <div className="flex items-center justify-between border-t px-4 py-3">
        <div className="flex gap-2">
          {(["task1", "task2"] as const).map((task) => (
            <Button
              key={task}
              type="button"
              variant={activeTask === task ? "default" : "outline"}
              aria-pressed={activeTask === task}
              onClick={() => setActiveTask(task)}
            >
              {task === "task1" ? t("fullTest.setup.task1Label") : t("fullTest.setup.task2Label")}
            </Button>
          ))}
        </div>
        <Button className="gap-2" size="lg" onClick={submitFullTest}>
          <Send className="size-4" />
          {t("fullTest.session.submitAll")}
        </Button>
      </div>
    )}
  </div>
);
```

### 7. Word count helper

Add at top of file:
```ts
function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => w.length > 0).length;
}
```

In component body:
```ts
const wordCount = countWords(activeTask === "task1" ? task1Essay : task2Essay);
```

### 8. activeQuestion derived value

```ts
const activeQuestion = activeTask === "task1" ? task1Question : task2Question;
```

(The guard `if (!task1Question || !task2Question) return null;` stays unchanged.)

## New i18n key needed

One new key: `fullTest.session.essayPlaceholder` — used as textarea placeholder.
Phase 2 adds this to both locale files.

## Success Criteria

- [x] Left panel shows question prompt text, scrollable, read-only
- [x] Right panel has a single full-height textarea, no structured sections
- [x] Word count updates live below the textarea
- [x] Task 1 / Task 2 tab buttons at bottom switch the active panel content
- [x] Active tab has primary color styling
- [x] Resize handle works (drag left/right)
- [x] Submit All button triggers grading (existing logic unchanged)
- [x] Submitting overlay still shows during grading
- [x] Timer still shows in header
- [x] No TypeScript errors

## Validation Log

### Session 2 — 2026-07-01
- FullTestSession rewritten to split-panel exam UI with prompt/image left side, single textarea right side, responsive panel direction, and bottom tab switcher
- Final switcher uses `Button` variants plus `aria-pressed`; avoided Radix Tabs because there are no separate tab panels
- Submission flow kept intact; timer and overlay retained
- Verified by `pnpm run typecheck` and `pnpm run check`
