# React Inline Text Annotation Patterns — Research Report

## 1. Standard Splitting Pattern (Core Algorithm)

**Standard approach:** Split text by substring matches, build segment array, render as spans.

```typescript
function splitTextByAnnotations(text: string, annotations: Annotation[]): Segment[] {
  // Sort by index to process left-to-right, avoiding index shifts
  const sorted = [...annotations].sort((a, b) => 
    text.indexOf(a.text) - text.indexOf(b.text)
  );

  const segments: Segment[] = [];
  let lastIndex = 0;

  sorted.forEach(ann => {
    const idx = text.indexOf(ann.text, lastIndex);
    if (idx === -1) return; // Handle missing match (see Q3)

    // [before, match, after]
    if (idx > lastIndex) segments.push({ text: text.slice(lastIndex, idx) });
    segments.push({ text: ann.text, annotation: ann });
    lastIndex = idx + ann.text.length;
  });

  if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex) });
  return segments;
}

// Render
<p>{segments.map((seg, i) => 
  seg.annotation ? (
    <ErrorSpan key={i} annotation={seg.annotation}>
      {seg.text}
    </ErrorSpan>
  ) : seg.text
)}</p>
```

**Trade-off vs library:** Custom 50-line implementation wins for KISS. `react-highlight-words` adds overhead; use only if regex pattern matching (not exact substrings) is needed.

---

## 2. Tooltip vs Popover (Mobile + Accessibility)

| Feature | Tooltip | Popover |
|---------|---------|---------|
| **Desktop hover** | Works well | Works |
| **Mobile tap** | Fails (no hover) | Works (click/tap) |
| **Interactive content** | No (hover-only) | Yes (dismissible, clickable) |
| **Accessibility** | Needs aria-describedby | Native Popover API handles focus/dismiss |
| **Best for IELTS use** | **Popover** — errors need interaction + mobile support |

**Recommendation:** Build `HybridAnnotation` using shadcn's `Popover` with responsive trigger (desktop: focus, mobile: click). Avoid Tooltip for error messages — users can't read while typing on mobile.

---

## 3. Overlapping & Missing Matches

**Overlapping annotations:** Sort by index; first match wins. If `{text: "the", correction: "..."}` overlaps `{text: "the cat", correction: "..."}`, process left-to-right to avoid scrambled indices.

**Missing match handling:**
- Log warning (dev): `console.warn('Annotation text not found: "${ann.text}"')`
- Gracefully skip in render (don't crash)
- Consider: Did user edit essay after annotation creation? Store character offsets + context checksum instead of raw text.

**Future-proof:** Use `{startIndex, endIndex}` + `contextBefore` to locate matches robustly. For MVP, accept substring-match brittleness.

---

## 4. Library vs Custom (KISS Analysis)

| Option | Bundle | Setup | Flexibility | Score |
|--------|--------|-------|-------------|-------|
| **Custom split** | 0 KB | 10 min | Full control | **Best for IELTS** |
| `react-highlight-words` | 2 KB | 5 min | Regex only | Overkill |
| `react-text-annotate` | 8 KB | 20 min | Interactive selection | Overkill |
| HiLiteTag | 12 KB | 30 min | Overlapping + labels | Overkill |

**Decision:** Write custom. IELTS annotations are non-interactive (read-only display). Library overhead not justified.

---

## 5. Accessibility (ARIA for Error Spans)

**Required attributes on annotated `<span>`:**

```jsx
<span
  className="error-annotation"
  aria-invalid="true"
  aria-describedby={`error-${id}`}
  role="doc-noteref"  // optional: marks as editorial annotation
>
  {errorText}
</span>

{/* Hidden by default, shown in Popover */}
<div id={`error-${id}`} hidden aria-live="polite">
  <strong>Correction:</strong> {correction}
  <div>{explanation}</div>
</div>
```

**Key rules:**
- `aria-invalid="true"` signals error state to screen readers
- `aria-describedby` links to correction content (required for context)
- **Don't use `aria-label`** on text spans (per WAI guidance — breaks natural reading)
- `aria-live="polite"` on Popover content (async announce when revealed)
- Maintain sufficient color contrast (4.5:1) + don't rely on color alone

**Mobile:** Popover content visible on tap ensures screen reader users can access it.

---

## Implementation Recommendation

**For Vite + React + shadcn/ui:**

1. Write custom `splitTextByAnnotations()` (50 lines)
2. Render segments with `<ErrorAnnotation>` wrapper
3. Wrap in `Popover` (shadcn) for correction + explanation
4. Use responsive trigger: `onFocus` (desktop) + `onClick` (mobile)
5. Add `aria-invalid` + `aria-describedby` to each span
6. Fallback: If match fails, log + skip annotation (don't crash)

**Bundle impact:** +0 KB (custom code only).

---

## Unresolved Questions

- Will essays be edited after annotation? If yes, use index + context hash instead of raw text.
- Should corrections be inline (always visible) or interactive (Popover only)?
