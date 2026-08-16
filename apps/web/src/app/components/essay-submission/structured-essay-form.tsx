import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "../ui/textarea";
import { Label } from "../ui/label";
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

export function StructuredEssayForm({
  taskType,
  sections,
  onChange,
  readOnly = false,
  highlightCollocations,
}: StructuredEssayFormProps) {
  const { t } = useTranslation("submission");
  const [focusedSection, setFocusedSection] = useState<string | null>(null);

  const handleSectionChange = (id: string, value: string) => {
    onChange(sections.map((s) => (s.id === id ? { ...s, content: value } : s)));
  };

  const totalWords = sections.reduce((sum, s) => {
    return sum + s.content.split(/\s+/).filter((w) => w.length > 0).length;
  }, 0);

  const useHighlight = readOnly && highlightCollocations !== undefined && highlightCollocations.length > 0;

  return (
    <div className="space-y-4">
      {sections.map((section) => (
        <div key={section.id} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label
              htmlFor={section.id}
              className={`text-sm font-medium transition-colors ${
                focusedSection === section.id ? "text-primary" : ""
              }`}
            >
              {t(`structured.${taskType}.${section.id}.label`, { defaultValue: section.label })}
            </Label>
            <span className="text-xs text-muted-foreground">
              {t("structured.sectionWordCount", {
                count: section.content.split(/\s+/).filter((w) => w.length > 0).length,
              })}
            </span>
          </div>
          {useHighlight ? (
            <HighlightedSampleSection content={section.content} collocations={highlightCollocations} />
          ) : (
            <Textarea
              id={section.id}
              placeholder={t(`structured.${taskType}.${section.id}.placeholder`, { defaultValue: section.placeholder })}
              value={section.content}
              onChange={(e) => handleSectionChange(section.id, e.target.value)}
              onFocus={() => setFocusedSection(section.id)}
              onBlur={() => setFocusedSection(null)}
              readOnly={readOnly}
              data-readonly={readOnly ? "true" : undefined}
              className="min-h-[100px] max-h-[300px] resize-y overflow-y-auto text-sm data-[readonly=true]:cursor-default data-[readonly=true]:bg-muted/30 data-[readonly=true]:opacity-90"
            />
          )}
        </div>
      ))}

      <div className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
        <span className="text-xs font-medium text-muted-foreground">{t("structured.totalWords")}</span>
        <span className={`text-sm font-semibold tabular-nums ${
          totalWords < 150 ? "text-orange-600" : totalWords >= 250 ? "text-emerald-600" : ""
        }`}>
          {totalWords}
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
      data-readonly="true"
      className="min-h-[100px] max-h-[300px] resize-y overflow-y-auto whitespace-pre-line rounded-md border bg-muted/30 p-3 text-sm leading-relaxed opacity-90"
    >
      {segments.map((segment, index) =>
        segment.kind === "highlight" ? (
          <mark
            key={index}
            title={`${segment.phrase} — ${meaningByPhrase.get(segment.phrase) ?? ""}`}
            className="rounded-sm bg-yellow-100 px-0.5 font-medium text-inherit dark:bg-yellow-900/40"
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
