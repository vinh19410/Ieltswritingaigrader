/**
 * Narrow overview figure lint. Allowlist years and age-bands first, then
 * flag only concrete quantity tokens. Word-numbers such as "six stages"
 * stay legal; residual phrases like "one half" are prompt-only.
 */
const YEAR_OR_AGE_BAND = /\b(?:19|20)\d{2}\b|\b\d{1,2}-\d{2}\b|\b65\+/gu;

const FIGURE_PATTERNS: RegExp[] = [
  /%/u,
  /\d[\d,.]*\s*per\s?cent/iu,
  /\d[\d,.]*\s*percent/iu,
  /\d[\d,.]*\s*(?:million|billion)\b/iu,
  /[$£€¥]\s*\d/u,
  /\d[\d,.]*\s*[$£€¥]/u,
  /\b(?:around|just over|just under|approximately|about|nearly|roughly)\s+\d/iu,
  /\b\d+\s+stages?\b/iu,
];

export function overviewContainsSpecificFigures(text: string): boolean {
  const stripped = text.replace(YEAR_OR_AGE_BAND, ' ');
  return FIGURE_PATTERNS.some((pattern) => pattern.test(stripped));
}

export function findOverviewContent(
  sections: Array<{ id?: string; role?: string; content?: string }>,
): string {
  const overview = sections.find((section) => section.id === 'overview' || section.role === 'overview');
  return overview?.content ?? '';
}

export function isOverviewFreeOfSpecificFigures(
  sections: Array<{ id?: string; role?: string; content?: string }>,
): boolean {
  return !overviewContainsSpecificFigures(findOverviewContent(sections));
}
