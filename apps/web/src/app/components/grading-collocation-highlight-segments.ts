export type RewriteSegment =
  | { kind: "text"; text: string }
  | { kind: "highlight"; text: string; phrase: string };

interface Match {
  start: number;
  end: number;
  phrase: string;
}

/**
 * Segments fullEssayRewrite text into plain text and highlighted collocation spans.
 * Matches case-insensitively but preserves original essay casing in output.
 * Longer matches win over shorter overlapping matches.
 *
 * Callers may pass any item shape that carries `phrase` (grading rewrites use
 * full collocation records; the sample-essay highlight path feeds phrase-only
 * items straight from the collocation endpoint).
 */
export function createCollocationHighlightSegments(
  fullEssayRewrite: string,
  collocations: ReadonlyArray<{ phrase: string }>,
): RewriteSegment[] {
  if (!fullEssayRewrite || collocations.length === 0) {
    return [{ kind: "text", text: fullEssayRewrite }];
  }

  const lowerEssay = fullEssayRewrite.toLowerCase();

  // Collect all non-overlapping matches, preferring longer ones
  const matches: Match[] = [];
  const covered = new Uint8Array(fullEssayRewrite.length);

  // Sort by phrase length descending so longer matches take priority
  const sorted = [...collocations].sort((a, b) => b.phrase.length - a.phrase.length);

  for (const col of sorted) {
    const needle = col.phrase.toLowerCase();
    if (!needle) continue;

    let searchFrom = 0;
    while (searchFrom < lowerEssay.length) {
      const idx = lowerEssay.indexOf(needle, searchFrom);
      if (idx === -1) break;

      const end = idx + needle.length;
      // Skip if any position in this range is already covered
      let overlaps = false;
      for (let i = idx; i < end; i++) {
        if (covered[i]) { overlaps = true; break; }
      }

      if (!overlaps) {
        matches.push({ start: idx, end, phrase: col.phrase });
        for (let i = idx; i < end; i++) covered[i] = 1;
      }

      searchFrom = idx + 1;
    }
  }

  if (matches.length === 0) {
    return [{ kind: "text", text: fullEssayRewrite }];
  }

  // Sort matches by start position
  matches.sort((a, b) => a.start - b.start);

  const segments: RewriteSegment[] = [];
  let cursor = 0;

  for (const m of matches) {
    if (cursor < m.start) {
      segments.push({ kind: "text", text: fullEssayRewrite.slice(cursor, m.start) });
    }
    segments.push({ kind: "highlight", text: fullEssayRewrite.slice(m.start, m.end), phrase: m.phrase });
    cursor = m.end;
  }

  if (cursor < fullEssayRewrite.length) {
    segments.push({ kind: "text", text: fullEssayRewrite.slice(cursor) });
  }

  return segments;
}
