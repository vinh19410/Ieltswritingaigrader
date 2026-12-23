import { ESSAY_CONTENT_MAX_LENGTH } from "@writebuddy/contracts";

/** The exact text sent for an essay written in sections. Blank if every section is blank. */
export function joinEssaySections(sections: ReadonlyArray<{ content: string }>): string {
  const content = sections.map((section) => section.content.trim()).join("\n\n");
  return content.trim() ? content : "";
}

/** Pass the exact string that will be sent, so the check agrees with the API. */
export function isEssayTooLong(content: string): boolean {
  return content.length > ESSAY_CONTENT_MAX_LENGTH;
}
