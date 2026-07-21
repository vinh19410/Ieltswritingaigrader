---
phase: 3
title: "Update web UI and fallbacks"
status: completed
priority: P1
dependencies: [1]
---

# Phase 3: Update web UI and fallbacks

## Overview

Update `collocation-suggestions-panel.tsx` to:
1. Replace `string` items in static fallbacks with `{ phrase, meaning }` objects.
2. Render both `phrase` and `meaning` in each badge/chip.

## Related Code Files

- Modify: `apps/web/src/app/components/essay-submission/collocation-suggestions-panel.tsx`

## Implementation Steps

1. Import `CollocationItem` from `@writebuddy/contracts` (or rely on `CollocationGroup` type which now contains `CollocationItem[]`).

2. Update `TASK2_FALLBACK` and `TASK1_FALLBACK` static arrays — convert every string item to `{ phrase, meaning }`:

```ts
const TASK2_FALLBACK: CollocationGroup[] = [
  {
    category: "Nêu quan điểm",
    items: [
      { phrase: "in my opinion", meaning: "theo tôi" },
      { phrase: "it is widely believed", meaning: "nhiều người tin rằng" },
      { phrase: "many people argue that", meaning: "nhiều người lập luận" },
      { phrase: "from my perspective", meaning: "từ góc nhìn của tôi" },
      { phrase: "it can be argued that", meaning: "có thể lập luận rằng" },
    ],
  },
  // … etc for all 5 categories
]
```

3. Update `CollocationGroupSection` to render `item.phrase` and `item.meaning`:

```tsx
function CollocationGroupSection({ group }: { group: CollocationGroup }) {
  const handleCopy = (phrase: string) => {
    navigator.clipboard.writeText(phrase).then(() => toast("Đã copy!"));
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">{group.category}</p>
      <div className="flex flex-wrap gap-1.5">
        {group.items.map((item, j) => (
          <Badge
            key={j}
            variant="secondary"
            className="cursor-pointer text-xs hover:bg-primary hover:text-primary-foreground transition-colors flex flex-col items-start gap-0"
            onClick={() => handleCopy(item.phrase)}
          >
            <span>{item.phrase}</span>
            <span className="text-[10px] opacity-70">{item.meaning}</span>
          </Badge>
        ))}
      </div>
    </div>
  );
}
```

4. Run `pnpm --filter @writebuddy/web typecheck` — should pass.

### Note on old cached data

If the API returns old-format data (plain strings from MongoDB cache), the panel rejects the malformed group shape and falls back to static suggestions. The API also rejects old cache hits before returning them, so this web guard is defensive.

## Success Criteria

- [x] All fallback items have `{ phrase, meaning }` shape
- [x] Badge renders English phrase on top, Vietnamese meaning below in smaller text
- [x] Copy-to-clipboard copies `phrase` only (English)
- [x] Typecheck passes for the web package
- [x] Visual: meaning is visually subordinate (smaller, lower opacity) to the phrase
