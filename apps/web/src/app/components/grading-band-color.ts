/** Shared IELTS band → Tailwind color utilities (live score UI + PDF print report). */

export type BandLabelKey =
  | "excellent"
  | "good"
  | "competent"
  | "modest"
  | "needsImprovement";

export function getBandColorClass(band: number): string {
  if (band >= 8) return "bg-green-500";
  if (band >= 7) return "bg-blue-500";
  if (band >= 6) return "bg-yellow-500";
  if (band >= 5) return "bg-orange-500";
  return "bg-red-500";
}

export function getBandLabelKey(band: number): BandLabelKey {
  if (band >= 8) return "excellent";
  if (band >= 7) return "good";
  if (band >= 6) return "competent";
  if (band >= 5) return "modest";
  return "needsImprovement";
}

export function getBandBarWidthPercent(band: number): number {
  const clamped = Math.min(9, Math.max(0, band));
  return (clamped / 9) * 100;
}
