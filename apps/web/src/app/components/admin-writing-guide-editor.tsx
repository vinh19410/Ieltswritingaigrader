import type { GuideSection, WritingQuestionTask } from "@writebuddy/contracts";
import { Badge } from "./ui/badge";
import { GuideSectionFields } from "./admin-writing-guide-section-fields";

const SECTION_KIND_LABELS: Record<GuideSection["kind"], string> = {
  intro: "Introduction",
  body: "Body",
  conclusion: "Conclusion",
  paraphrasing: "Paraphrasing",
  "t1-introduction": "Introduction (T1)",
  "t1-overview": "Overview (T1)",
  "t1-body": "Body (T1)",
  generic: "Generic",
};

/** Body-ish sections carry a title; everything else has none to compare. */
function sectionTitle(section: GuideSection): string | undefined {
  return section.kind === "body" || section.kind === "t1-body" ? section.title : undefined;
}

/**
 * Final client-side guard before PATCHing: the guide scaffold (section count,
 * kind order, and body titles — Task 1 titles are hard-locked to Body 1/2, and
 * comparing Task 2 body titles also catches a wholesale reorder of the two
 * body sections) must stay byte-identical to what the admin GET returned. The
 * UI never offers add/remove/reorder controls, so a violation here means a
 * programming bug — refuse to send rather than eat a 400.
 */
export function assertLockedGuideShape(
  task: WritingQuestionTask,
  original: GuideSection[],
  draft: GuideSection[],
): void {
  if (draft.length !== original.length) {
    throw new Error(
      `Khung hướng dẫn (${task}) phải giữ đúng ${original.length} section — không thêm/bớt section.`,
    );
  }
  for (let i = 0; i < original.length; i += 1) {
    const originalSection = original[i];
    const draftSection = draft[i];
    if (!draftSection || originalSection.kind !== draftSection.kind) {
      throw new Error(
        `Thứ tự section phải giữ nguyên ở vị trí ${i + 1} (${originalSection.kind}).`,
      );
    }
    const originalTitle = sectionTitle(originalSection);
    if (originalTitle !== undefined && originalTitle !== sectionTitle(draftSection)) {
      throw new Error(
        `Tiêu đề section ${i + 1} phải giữ nguyên ("${originalTitle}").`,
      );
    }
  }
}

/**
 * Build the PATCH body sections: body sections always go out with
 * `collocations: []` — the field is a legacy compat surface the API parser
 * strips anyway, and the dedicated collocations tab owns that content.
 */
export function toGuidePatchSections(sections: GuideSection[]): GuideSection[] {
  return sections.map((section) =>
    section.kind === "body" ? { ...section, collocations: [] } : section,
  );
}

/**
 * Structured editor for a cached writing guide. Fully controlled: the parent
 * owns the draft array (and thus dirty tracking + reset-on-refetch); this
 * component only renders each locked section's fields and emits the next
 * full sections array.
 */
export function AdminWritingGuideEditor({
  sections,
  onChange,
}: {
  sections: GuideSection[];
  onChange: (next: GuideSection[]) => void;
}) {
  const replaceSection = (index: number, next: GuideSection) => {
    onChange(sections.map((section, i) => (i === index ? next : section)));
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Khung section bị khóa theo framework (không thêm/bớt/đổi thứ tự section).
        Chỉ chỉnh nội dung từng trường.
      </p>
      {sections.map((section, index) => (
        <div key={index} className="space-y-3 rounded-md border p-3">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px]">
              {index + 1}
            </Badge>
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {SECTION_KIND_LABELS[section.kind]}
            </span>
          </div>
          <GuideSectionFields section={section} onReplace={(next) => replaceSection(index, next)} />
        </div>
      ))}
    </div>
  );
}
