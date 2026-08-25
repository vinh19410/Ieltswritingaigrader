import type { UseMutationResult } from "@tanstack/react-query";
import type { AdminFeedbackItem } from "@writebuddy/contracts";
import { FeedbackContextCell } from "./feedback-context-cell";
import {
  feedbackStatusBadgeVariant,
  feedbackStatusLabel,
  normalizeFeedbackStatus,
} from "./feedback-status";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { TableCell, TableRow } from "./ui/table";

type StatusMutation = UseMutationResult<
  AdminFeedbackItem,
  Error,
  { id: string; status: "pending" | "processed" }
>;

type AdminFeedbackInboxRowProps = {
  item: AdminFeedbackItem;
  when: string;
  statusMutation: StatusMutation;
  onShowDetails: (item: AdminFeedbackItem) => void;
};

export function AdminFeedbackInboxRow({
  item,
  when,
  statusMutation,
  onShowDetails,
}: AdminFeedbackInboxRowProps) {
  const status = normalizeFeedbackStatus(item.status);

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-xs">{when}</TableCell>
      <TableCell className="text-xs font-medium">{item.type}</TableCell>
      <TableCell className="max-w-md">
        {/* Plain text only — never HTML for stored user messages. */}
        <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm">{item.message}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1 h-7 px-2 text-xs"
          onClick={() => onShowDetails(item)}
        >
          Details
        </Button>
      </TableCell>
      <TableCell className="text-xs">{item.allowContact ? "yes" : "no"}</TableCell>
      <TableCell className="max-w-[12rem] text-xs text-muted-foreground">
        <FeedbackContextCell context={item.context} userId={item.userId} />
      </TableCell>
      <TableCell className="font-mono text-xs">{item.userId}</TableCell>
      <TableCell className="whitespace-nowrap">
        <div className="flex items-center gap-2">
          <Badge variant={feedbackStatusBadgeVariant(item.status)}>
            {feedbackStatusLabel(item.status)}
          </Badge>
          <Switch
            aria-label={`Toggle status for feedback ${item.id}`}
            checked={status === "processed"}
            disabled={statusMutation.isPending && statusMutation.variables?.id === item.id}
            onCheckedChange={() =>
              statusMutation.mutate({
                id: item.id,
                status: status === "processed" ? "pending" : "processed",
              })
            }
          />
        </div>
      </TableCell>
    </TableRow>
  );
}
