import { useTranslation } from "react-i18next";
import { Textarea } from "../ui/textarea";
import { Label } from "../ui/label";
import { cn } from "../ui/utils";
import { createCollocationHighlightSegments } from "../grading-collocation-highlight-segments";

interface StructuredEssayFormProps {
  taskType: "task1" | "task2";
  sections: EssaySection[];
  onChange: (sections: EssaySection[]) => void;
  readOnly?: boolean;
  /**
   * Collocation suggestions to highlight inside a read-only sample essay.
   * Only rendered when `readOnly` is set; the editable mode always uses the
   * plain textarea.
   */
  highlightCollocations?: Array<{ phrase: string; meaning: string }>;
}

export interface EssaySection {
  id: string;
  label: string;
  placeholder: string;
  content: string;
}

export function getDefaultSections(taskType: "task1" | "task2"): EssaySection[] {
  if (taskType === "task1") {
    return [
      { id: "introduction", label: "Introduction", placeholder: "", content: "" },
      { id: "overview", label: "Overview", placeholder: "", content: "" },
      { id: "body1", label: "Body 1", placeholder: "", content: "" },
      { id: "body2", label: "Body 2", placeholder: "", content: "" },
    ];
  }
  return [
    { id: "introduction", label: "Introduction", placeholder: "", content: "" },
    { id: "body1", label: "Body 1", placeholder: "", content: "" },
    { id: "body2", label: "Body 2", placeholder: "", content: "" },
    { id: "conclusion", label: "Conclusion", placeholder: "", content: "" },
  ];
}

const FREE_SECTION_ID = "essay";

/** An essay written in one box is a single section, so counting, submitting and revising treat both alike. */
export function createFreeSection(content = ""): EssaySection[] {
  return [{ id: FREE_SECTION_ID, label: "Your essay", placeholder: "", content }];
}

export function isFreeWriting(sections: EssaySection[]): boolean {
  return sections.length === 1 && sections[0].id === FREE_SECTION_ID;
}

/** IELTS marks down essays shorter than this. */
const MINIMUM_WORDS = { task1: 150, task2: 250 } as const;

const ESSAY_TEXT_CLASS = "min-h-28 px-5 pt-1 pb-5 font-serif text-base leading-[1.85] sm:px-8";

export function countEssayWords(content: string): number {
  return content.split(/\s+/).filter((word) => word.length > 0).length;
}

export function StructuredEssayForm({
  taskType,
  sections,
  onChange,
  readOnly = false,
  highlightCollocations,
}: StructuredEssayFormProps) {
  const { t } = useTranslation(["submission", "studio"]);

  const handleSectionChange = (id: string, value: string) => {
    onChange(sections.map((s) => (s.id === id ? { ...s, content: value } : s)));
  };

  const totalWords = sections.reduce((sum, section) => sum + countEssayWords(section.content), 0);
  const minimum = MINIMUM_WORDS[taskType];
  const missing = Math.max(minimum - totalWords, 0);

  const isFree = isFreeWriting(sections);
  const copyKey = (section: EssaySection) => (isFree ? "structured.free" : `structured.${taskType}.${section.id}`);

  const useHighlight = readOnly && highlightCollocations !== undefined && highlightCollocations.length > 0;

  return (
    <div className="mx-auto w-full max-w-[760px] overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="divide-y">
        {sections.map((section) => (
          <div
            key={section.id}
            className="group relative before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary before:opacity-0 focus-within:before:opacity-100"
          >
            <div className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-8">
              <Label
                htmlFor={section.id}
                className="text-xs font-semibold text-muted-foreground transition-colors group-focus-within:text-primary"
              >
                {t(`${copyKey(section)}.label`, { defaultValue: section.label })}
              </Label>
              {/* With one box this would repeat the total below. */}
              {!isFree && (
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {t("structured.sectionWordCount", { count: countEssayWords(section.content) })}
                </span>
              )}
            </div>
            {useHighlight ? (
              <HighlightedSampleSection content={section.content} collocations={highlightCollocations} />
            ) : (
              <Textarea
                id={section.id}
                lang="en"
                placeholder={t(`${copyKey(section)}.placeholder`, { defaultValue: section.placeholder })}
                value={section.content}
                onChange={(e) => handleSectionChange(section.id, e.target.value)}
                readOnly={readOnly}
                data-readonly={readOnly ? "true" : undefined}
                // The bar and label colour show focus; the outline stays for forced-colours mode.
                // Browsers without field-sizing cannot grow the box, so they get a handle instead.
                className={cn(
                  ESSAY_TEXT_CLASS,
                  "rounded-none border-0 bg-transparent outline-transparent focus-visible:outline-transparent md:text-base",
                  "not-supports-[field-sizing:content]:resize-y",
                  isFree ? "min-h-112" : "not-supports-[field-sizing:content]:min-h-48",
                  "data-[readonly=true]:cursor-default",
                )}
              />
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t bg-muted/50 px-5 py-3 text-xs sm:px-8">
        <span className="font-medium text-muted-foreground">
          {t("structured.totalWords")}{" "}
          <span className="text-sm font-semibold text-foreground tabular-nums">{totalWords}</span>
        </span>
        <span className={cn("font-medium", missing > 0 ? "text-warning-soft-foreground" : "text-success-soft-foreground")}>
          {missing > 0
            ? t("studio:words.missing", { count: missing, minimum })
            : t("studio:words.enough", { minimum })}
        </span>
      </div>
    </div>
  );
}

/**
 * Read-only sample essay section with suggested collocations highlighted.
 * Falls back naturally: no matching phrase renders as plain text spans.
 */
function HighlightedSampleSection({
  content,
  collocations,
}: {
  content: string;
  collocations: Array<{ phrase: string; meaning: string }>;
}) {
  const meaningByPhrase = new Map(collocations.map(({ phrase, meaning }) => [phrase, meaning]));
  const segments = createCollocationHighlightSegments(content, collocations);

  return (
    <div
      lang="en"
      data-readonly="true"
      className={cn(ESSAY_TEXT_CLASS, "break-words whitespace-pre-line")}
    >
      {segments.map((segment, index) =>
        segment.kind === "highlight" ? (
          <mark
            key={index}
            title={`${segment.phrase} — ${meaningByPhrase.get(segment.phrase) ?? ""}`}
            className="rounded-sm border-b border-criterion-lr-border bg-criterion-lr-soft px-0.5 text-inherit"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        )
      )}
    </div>
  );
}
