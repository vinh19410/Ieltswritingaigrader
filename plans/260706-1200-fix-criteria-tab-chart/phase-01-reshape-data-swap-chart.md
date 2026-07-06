---
phase: 01
title: Reshape data + swap BarChart to LineChart
status: completed
priority: P2
effort: 1h
---

## Context Links
- Parent plan: [plan.md](./plan.md)
- Target file: `apps/web/src/app/components/ErrorTracking.tsx`
- Contract: `packages/contracts/src/tracking-contracts.ts`
- Reference pattern: same file, tab "progress" (`LineChart` with date X-axis)

## Overview

**Date:** 2026-07-06
**Description:** The "Theo tiêu chí" tab uses a `BarChart` where X-axis = criterion name and bars are labeled `essay1`–`essay5`. These labels carry no temporal context, making the chart unreadable. The `date` field already exists in `criteriaProgress[].submissions[].date` — no backend work needed.

**Goal:** Pivot the data shape from criterion-row-with-essay-columns to date-row-with-criterion-columns, then swap `BarChart` → `LineChart` with 4 `<Line>` components (one per criterion).

## Key Insights

1. `criteriaProgressItemSchema.submissions` already has `{ date: string, band: number }` — the date is there, just thrown away in the current transform.
2. The current transform at `ErrorTracking.tsx:111–117` builds `criteriaChartData` incorrectly for a time-series visualization.
3. The tab "progress" (`LineChart` at lines 243–260) already demonstrates the correct pattern — date on X-axis, single `dataKey` line.
4. `BarChart` import can be removed after the swap; `barColors` and `maxSubmissions` variables become dead code.

## Requirements

- X-axis shows formatted date (same locale format as tab "progress": `month short + day`)
- 4 `<Line>` components, colors from existing `barColors` array
- Legend labels = criterion display names (from i18n `t('criteria.*')`) — use keys `taskResponse | coherenceCohesion | lexicalResource | grammaticalRange`
- Tooltip shows band score per criterion on hover
- Y-axis domain `[4, 9]` preserved
- No `essay1` / `essay2` labels anywhere in this tab

## Related Code Files

| File | Role |
|------|------|
| `apps/web/src/app/components/ErrorTracking.tsx` | Only file to change |
| `packages/contracts/src/tracking-contracts.ts` | Read-only — confirms `date` field exists |
| `apps/web/src/i18n/locales/vi/tracking.json` | Read-only — criterion label keys |

## Implementation Steps

### 1. Replace the `criteriaChartData` transform (lines 111–117)

**Current (wrong):**
```ts
const criteriaChartData = data.criteriaProgress.map((c) => {
  const row: Record<string, string | number> = { name: c.name };
  c.submissions.forEach((s, i) => {
    row[`essay${i + 1}`] = s.band;
  });
  return row;
});
const maxSubmissions = Math.max(...data.criteriaProgress.map((c) => c.submissions.length), 0);
const barColors = ["#8884d8", "#82ca9d", "#ffc658", "#ff7c7c", "#a28bf4"];
```

**New (correct time-series shape):**
```ts
// Collect all unique dates across all criteria, sorted ascending
const allDates = Array.from(
  new Set(data.criteriaProgress.flatMap((c) => c.submissions.map((s) => s.date)))
).sort();

const criteriaLineData = allDates.map((date) => {
  const row: Record<string, string | number> = {
    date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  };
  data.criteriaProgress.forEach((c) => {
    const submission = c.submissions.find((s) => s.date === date);
    if (submission) row[c.name] = submission.band;  // c.name is the criterion key
  });
  return row;
});

const criterionColors: Record<string, string> = {
  taskResponse: "#8884d8",
  coherenceCohesion: "#82ca9d",
  lexicalResource: "#ffc658",
  grammaticalRange: "#ff7c7c",
};
```

> Note: `c.name` in `criteriaProgress` is the human-readable label (e.g. "Task Response") from the API, not the criterion key. Check `tracking-stats.service.ts` to confirm whether `c.name` is the i18n key or a display string — if it's a display string, use `CRITERION_ORDER` as the authoritative key list instead and match by position.

### 2. Swap chart JSX in the `criteria` TabsContent (lines 263–289)

**Remove:** `BarChart`, `Bar`, dynamic `Array.from({ length: maxSubmissions }...` rendering, `barColors` usage.

**Replace with:**
```tsx
<ResponsiveContainer width="100%" height={350}>
  <LineChart data={criteriaLineData}>
    <CartesianGrid strokeDasharray="3 3" />
    <XAxis dataKey="date" />
    <YAxis domain={[4, 9]} />
    <Tooltip />
    <Legend />
    {CRITERION_ORDER.map((criterion) => (
      <Line
        key={criterion}
        type="monotone"
        dataKey={criterion}   // must match key used in criteriaLineData rows
        stroke={criterionColors[criterion]}
        strokeWidth={2}
        name={t(`criteria.${criterion}`)}
        connectNulls
      />
    ))}
  </LineChart>
</ResponsiveContainer>
```

### 3. Clean up dead imports/variables

- Remove `BarChart`, `Bar` from recharts import if no longer used elsewhere in the file.
- Remove `maxSubmissions` and `barColors` variables.

## Todo List

- [ ] Verify whether `criteriaProgress[].name` is criterion key or display string by checking `tracking-stats.service.ts`
- [ ] Update data transform (step 1)
- [ ] Replace chart JSX (step 2)
- [ ] Remove dead code (step 3)
- [ ] Run `pnpm typecheck` in `apps/web`
- [ ] Start dev server and visually verify the chart in browser

## Success Criteria

- Tab "Theo tiêu chí" renders a line chart with date on X-axis
- 4 colored lines visible, one per IELTS criterion
- Tooltip shows band per criterion on hover
- No "Essay 1 / Essay 2" labels in legend or axis
- TypeScript compiles clean, no console errors

## Risk Assessment

| Risk | Likelihood | Mitigation |
|------|-----------|------------|
| `c.name` is display string not criterion key | Medium | Check service before transform; use `CRITERION_ORDER` positional match if needed |
| Multiple submissions on same date (e.g. two essays same day) | Low | `find` picks first; acceptable for now — dedup strategy out of scope |
| Empty `criteriaProgress` array | Low | `allDates` will be `[]`, chart renders empty gracefully |

## Security Considerations

None — purely presentational transform, no API changes, no user input.

## Next Steps

After phase completes: close the plan. No follow-on phases needed.
