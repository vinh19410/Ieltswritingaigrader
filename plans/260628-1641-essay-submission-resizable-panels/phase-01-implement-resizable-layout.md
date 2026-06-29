---
phase: 1
title: "Implement Resizable Layout"
status: completed
priority: P2
dependencies: []
---

# Phase 1: Implement Resizable Layout

## Overview

Thay thế 3 frame cố định trong `EssaySubmission.tsx` bằng `ResizablePanelGroup` từ `components/ui/resizable.tsx` (đã có sẵn). Set `minSize` cho từng panel để tránh collapse quá nhỏ. Preserve responsive breakpoints: left panel chỉ render ở `lg+`, right panel ở `xl+`.

## Architecture

```
ResizablePanelGroup direction="horizontal"
├── ResizablePanel id="guide"   defaultSize=22 minSize=15  [hidden lg:flex only]
├── ResizableHandle withHandle
├── ResizablePanel id="editor"  defaultSize=56 minSize=40
├── ResizableHandle withHandle  [hidden xl:flex only]
└── ResizablePanel id="collocations" defaultSize=22 minSize=15 [hidden xl:flex only]
```

**Min size rationale (percentage-based):**
| Panel | minSize | ~px at 1280px | Lý do |
|-------|---------|---------------|-------|
| Writing Guide (left) | 15% | ~192px | Đủ đọc guide content |
| Essay Editor (main) | 40% | ~512px | Textarea cần không gian |
| Collocations (right) | 15% | ~192px | Đủ hiển thị suggestions |

**Responsive strategy:** Dùng `useBreakpoint` hook (hoặc check window width) để conditionally render left/right panels + handles. Khi left panel không render, `defaultSize` của editor điều chỉnh lại.

## Related Code Files

- Modify: `apps/web/src/app/components/EssaySubmission.tsx`
- Read: `apps/web/src/app/components/ui/resizable.tsx` (đã có `ResizablePanelGroup`, `ResizablePanel`, `ResizableHandle`)

## Implementation Steps

1. **Đọc `resizable.tsx`** để nắm API: `ResizablePanelGroup`, `ResizablePanel` (props: `id`, `defaultSize`, `minSize`, `collapsible`), `ResizableHandle` (prop: `withHandle`)

2. **Thêm breakpoint detection** trong `EssaySubmission.tsx`:
   ```ts
   // Đơn giản nhất — dùng window matchMedia hoặc Tailwind breakpoint hook nếu đã có
   const isLg = useMediaQuery("(min-width: 1024px)");
   const isXl = useMediaQuery("(min-width: 1280px)");
   ```
   Kiểm tra xem project đã có `useMediaQuery` hay `useBreakpoint` hook chưa trước khi tạo mới.

3. **Thay outer div** thành `ResizablePanelGroup`:
   ```tsx
   // Before
   <div className={cn("relative flex h-[calc(100vh-4rem)] w-full gap-0 overflow-hidden", editorClassName)}>

   // After
   <ResizablePanelGroup
     direction="horizontal"
     className={cn("relative h-[calc(100vh-4rem)] w-full overflow-hidden", editorClassName)}
   >
   ```

4. **Wrap left aside** trong `ResizablePanel`:
   ```tsx
   {isLg && (
     <>
       <ResizablePanel id="guide" defaultSize={22} minSize={15}>
         <aside className="flex h-full w-full flex-col border-r bg-muted/20">
           {/* existing content */}
         </aside>
       </ResizablePanel>
       <ResizableHandle withHandle />
     </>
   )}
   ```

5. **Wrap main** trong `ResizablePanel` với dynamic `defaultSize`:
   ```tsx
   <ResizablePanel
     id="editor"
     defaultSize={isXl ? 56 : isLg ? 78 : 100}
     minSize={40}
   >
     <main className="flex h-full min-w-0 flex-col">
       {/* existing content — không đổi */}
     </main>
   </ResizablePanel>
   ```

6. **Wrap right aside** trong `ResizablePanel`:
   ```tsx
   {isXl && (
     <>
       <ResizableHandle withHandle />
       <ResizablePanel id="collocations" defaultSize={22} minSize={15}>
         <aside className="flex h-full w-full flex-col border-l bg-muted/20">
           {/* existing content */}
         </aside>
       </ResizablePanel>
     </>
   )}
   ```

7. **Đóng `ResizablePanelGroup`** thay cho closing `</div>`

8. **Bỏ `hidden lg:block` / `hidden xl:block`** khỏi aside — visibility giờ do conditional render quản lý.

9. **Compile check**: `cd apps/web && pnpm tsc --noEmit`

## Success Criteria

- [ ] 3 panels resize được bằng drag handle trên desktop (≥1280px)
- [ ] Left panel không nhỏ hơn 15% khi kéo
- [ ] Main panel không nhỏ hơn 40% khi kéo
- [ ] Right panel không nhỏ hơn 15% khi kéo
- [ ] Drag handle hiện visible grip (withHandle=true)
- [ ] Tablet (lg, <xl): chỉ left + main, right panel không render
- [ ] Mobile (<lg): chỉ main panel
- [ ] TypeScript compile không lỗi
- [ ] Full-test session (`FullTestSession`) vẫn hoạt động (dùng `EssaySubmission` với `editorClassName="h-full min-h-0"`)

## Risk Assessment

- **`useMediaQuery` chưa có:** Kiểm tra trước, nếu chưa có thì tạo hook nhỏ trong `apps/web/src/app/hooks/use-media-query.ts` (~10 dòng).
- **`defaultSize` sum ≠ 100 khi conditionally render:** Không cần đúng 100 — `react-resizable-panels` tự normalize. Nhưng nếu muốn explicit, tính lại theo breakpoint.
- **`editorClassName` override height:** `FullTestSession` truyền `editorClassName="h-full min-h-0"` — cần verify class merge với ResizablePanelGroup không conflict.
