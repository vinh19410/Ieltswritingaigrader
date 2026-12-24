import { useTranslation } from "react-i18next";

export type ResultsJumpTarget = "overview" | "errors" | "logic" | "rewrite";

/**
 * Links to the parts of a long results page. Callers pass only the parts that hold data.
 * The click is handled in place: a real hash change would add a history entry, and the
 * page's Back button would then only undo the jump.
 */
export function ResultsJumpBar({
  items,
  onJump,
}: {
  items: { target: ResultsJumpTarget; sectionId: string }[];
  onJump: (sectionId: string) => void;
}) {
  const { t } = useTranslation("results");

  // One link leads nowhere the reader is not already.
  if (items.length < 2) return null;

  return (
    <nav aria-label={t("jumpBar.label")} className="overflow-x-auto border-t px-2">
      <ul className="flex w-max gap-1 py-1">
        {items.map(({ target, sectionId }) => (
          <li key={target}>
            <a
              href={`#${sectionId}`}
              className="inline-flex min-h-9 items-center rounded-md px-3 text-[0.8125rem] font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-coarse:min-h-11"
              onClick={(event) => {
                event.preventDefault();
                onJump(sectionId);
              }}
            >
              {t(`jumpBar.${target}`)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
