/** Band-score math shared by the web results UI and the API report email. */

export function roundToNearestHalf(value: number): number {
  return Math.round(value * 2) / 2
}

/** Official IELTS Full Test weight: Task 2 counts double Task 1. */
export function fullTestOverallBand(task1Band: number, task2Band: number): number {
  return roundToNearestHalf((task1Band + 2 * task2Band) / 3)
}
