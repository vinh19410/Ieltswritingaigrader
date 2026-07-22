type CssRuleLike = {
  readonly cssText?: string;
};

type LinkedStylesheetLike = {
  readonly href: string | null;
  readonly disabled?: boolean;
  readonly cssRules?: ArrayLike<CssRuleLike>;
};

/**
 * Production builds load Tailwind through a linked stylesheet. html2canvas-pro
 * clones inline style tags, but its capture iframe can render before linked CSS
 * is available, so serialize accessible linked rules for synchronous injection.
 */
export function collectLinkedStylesheetCss(
  styleSheets: Iterable<LinkedStylesheetLike>,
): string {
  const rules: string[] = [];

  for (const sheet of styleSheets) {
    if (!sheet.href || sheet.disabled) continue;

    try {
      for (const rule of Array.from(sheet.cssRules ?? [])) {
        if (rule.cssText) rules.push(rule.cssText);
      }
    } catch {
      // Cross-origin stylesheets may block cssRules access. They are unrelated
      // to the same-origin application CSS required by the printable report.
    }
  }

  return rules.join("\n");
}

export function injectLinkedStylesheetCss(
  clonedDocument: Document,
  cssText: string,
): void {
  if (!cssText) return;

  const style = clonedDocument.createElement("style");
  style.setAttribute("data-grading-pdf-capture-styles", "true");
  style.textContent = cssText;
  clonedDocument.head.appendChild(style);
}
