import type { SampleEssaySection, WritingQuestionTask } from "@writebuddy/contracts";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

/**
 * Fixed scaffold ids the API normalizer enforces per task — mirrors the API's
 * SAMPLE_SECTION_IDS. The editor renders exactly these ids, in this order, and
 * never lets the id change: the PATCH rejects anything else.
 */
export const SAMPLE_SECTION_IDS: Record<WritingQuestionTask, string[]> = {
  task1: ["introduction", "overview", "body1", "body2"],
  task2: ["introduction", "body1", "body2", "conclusion"],
};

const SAMPLE_SECTION_LABELS: Record<string, string> = {
  introduction: "Introduction",
  overview: "Overview",
  body1: "Body 1",
  body2: "Body 2",
  conclusion: "Conclusion",
};

/** Renders the draft sections in the task's fixed id order. */
export function orderSampleEssaySections(
  task: WritingQuestionTask,
  sections: SampleEssaySection[],
): SampleEssaySection[] {
  const byId = new Map(sections.map((section) => [section.id, section]));
  return SAMPLE_SECTION_IDS[task].map((id) => ({
    id,
    content: byId.get(id)?.content ?? "",
  }));
}

/**
 * Structured editor for a framework sample essay: four textareas with the
 * task's fixed section ids. Fully controlled — emits the next full sections
 * array in fixed id order.
 */
export function AdminSampleEssayEditor({
  task,
  sections,
  onChange,
}: {
  task: WritingQuestionTask;
  sections: SampleEssaySection[];
  onChange: (next: SampleEssaySection[]) => void;
}) {
  const ordered = orderSampleEssaySections(task, sections);

  const replaceContent = (id: string, content: string) => {
    onChange(ordered.map((section) => (section.id === id ? { ...section, content } : section)));
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Khung 4 section bị khóa theo framework (không thêm/bớt/đổi thứ tự section).
      </p>
      {ordered.map((section) => (
        <div key={section.id} className="space-y-1.5">
          <Label htmlFor={section.id} className="text-sm font-medium">
            {SAMPLE_SECTION_LABELS[section.id] ?? section.id}
          </Label>
          <Textarea
            id={section.id}
            rows={6}
            value={section.content}
            onChange={(e) => replaceContent(section.id, e.target.value)}
            className="min-h-[120px]"
          />
        </div>
      ))}
    </div>
  );
}
