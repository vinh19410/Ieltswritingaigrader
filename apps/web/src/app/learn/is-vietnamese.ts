/** Letters that only Vietnamese has. English loanwords such as "café" pass. */
export function isVietnamese(text: string): boolean {
  return /[ăđơưạ-ỹ]/i.test(text.normalize("NFC"));
}
