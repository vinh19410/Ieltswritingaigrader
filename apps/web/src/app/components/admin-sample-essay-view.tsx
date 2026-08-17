import type { SampleEssaySection } from "@writebuddy/contracts";
import { orderSampleEssaySections } from "./admin-sample-essay-editor";
import type { WritingQuestionTask } from "@writebuddy/contracts";

/**
 * Read-only render of the cached sample essay (legacy or stale framework).
 * Plain text only — no dangerouslySetInnerHTML, the content is stored AI text.
 */
export function AdminSampleEssayView({
  task,
  sections,
}: {
  task: WritingQuestionTask;
  sections: SampleEssaySection[];
}) {
  const ordered = orderSampleEssaySections(task, sections);
  return (
    <div className="space-y-3 rounded-md border bg-muted/20 p-3 text-sm">
      {ordered.map((section) => (
        <div key={section.id} className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {section.id}
          </p>
          <p className="whitespace-pre-wrap text-foreground">{section.content}</p>
        </div>
      ))}
    </div>
  );
}
