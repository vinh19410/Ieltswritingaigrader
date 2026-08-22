import type { FeedbackContext } from "@writebuddy/contracts";
import { Link } from "@tanstack/react-router";
import { Badge } from "./ui/badge";

export type FeedbackContextChipItem = {
  key: string;
  label: string;
  title: string;
  submissionId?: string;
};

export function feedbackContextChipItems(context: FeedbackContext): FeedbackContextChipItem[] {
  const items: FeedbackContextChipItem[] = [];

  if (context.screen) {
    items.push({
      key: "screen",
      label: context.screen,
      title: context.screen,
    });
  }

  const idFields: Array<{
    key: keyof Pick<
      FeedbackContext,
      | "questionId"
      | "submissionId"
      | "fullTestSessionId"
      | "task1QuestionId"
      | "task2QuestionId"
    >;
    prefix: string;
  }> = [
    { key: "questionId", prefix: "q" },
    { key: "submissionId", prefix: "s" },
    { key: "fullTestSessionId", prefix: "ft" },
    { key: "task1QuestionId", prefix: "t1" },
    { key: "task2QuestionId", prefix: "t2" },
  ];

  for (const { key, prefix } of idFields) {
    const value = context[key];
    if (typeof value !== "string" || value.length === 0) continue;
    items.push({
      key,
      label: `${prefix}:${value.slice(0, 8)}`,
      title: value,
      ...(key === "submissionId" ? { submissionId: value } : {}),
    });
  }

  return items;
}

export function hasFeedbackContextDisplay(context: FeedbackContext): boolean {
  return Boolean(
    context.path ||
      context.locale ||
      context.appVersion ||
      context.screen ||
      context.questionId ||
      context.submissionId ||
      context.fullTestSessionId ||
      context.task1QuestionId ||
      context.task2QuestionId,
  );
}

type FeedbackContextCellProps = {
  context: FeedbackContext;
  userId: string;
};

export function FeedbackContextCell({ context, userId }: FeedbackContextCellProps) {
  const chips = feedbackContextChipItems(context);

  if (!hasFeedbackContextDisplay(context)) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <div className="space-y-1">
      <div className="space-y-0.5">
        {context.path ? <div>{context.path}</div> : null}
        {context.locale ? <div>{context.locale}</div> : null}
        {context.appVersion ? <div>v{context.appVersion}</div> : null}
      </div>
      {chips.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {chips.map((chip) =>
            chip.submissionId ? (
              <Badge key={chip.key} variant="outline" className="font-mono text-[10px]">
                <Link
                  to="/admin/users/$userId/submissions/$submissionId"
                  params={{ userId, submissionId: chip.submissionId }}
                  className="underline underline-offset-2"
                  title={chip.title}
                >
                  {chip.label}
                </Link>
              </Badge>
            ) : (
              <Badge
                key={chip.key}
                variant="outline"
                className="font-mono text-[10px]"
                title={chip.title}
              >
                {chip.label}
              </Badge>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}
