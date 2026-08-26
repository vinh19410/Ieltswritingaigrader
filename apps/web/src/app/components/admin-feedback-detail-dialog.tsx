import type { UseMutationResult } from "@tanstack/react-query";
import type { AdminFeedbackItem } from "@writebuddy/contracts";
import { FeedbackContextCell } from "./feedback-context-cell";
import {
  feedbackStatusBadgeVariant,
  feedbackStatusLabel,
  normalizeFeedbackStatus,
} from "./feedback-status";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";

type StatusMutation = UseMutationResult<
  AdminFeedbackItem,
  Error,
  { id: string; status: "pending" | "processed" }
>;

type AdminFeedbackDetailDialogProps = {
  /** Snapshot taken from list data or the latest mutation response — no refetch. */
  item: AdminFeedbackItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  statusMutation: StatusMutation;
};

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export function AdminFeedbackDetailDialog({
  item,
  open,
  onOpenChange,
  statusMutation,
}: AdminFeedbackDetailDialogProps) {
  const status = normalizeFeedbackStatus(item.status);
  const mutationInFlight =
    statusMutation.isPending && statusMutation.variables?.id === item.id;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <span className="font-mono text-xs uppercase">{item.type}</span>
            <Badge variant={feedbackStatusBadgeVariant(item.status)}>
              {feedbackStatusLabel(item.status)}
            </Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* Plain text only — never HTML for stored user messages. */}
          <p className="whitespace-pre-wrap break-words text-sm">{item.message}</p>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-muted-foreground">Created</dt>
            <dd>{formatWhen(item.createdAt)}</dd>
            <dt className="text-muted-foreground">Processed</dt>
            <dd>{formatWhen(item.processedAt)}</dd>
            <dt className="text-muted-foreground">Contact</dt>
            <dd>{item.allowContact ? "yes" : "no"}</dd>
            <dt className="text-muted-foreground">User</dt>
            <dd className="font-mono">{item.userId}</dd>
          </dl>
          <FeedbackContextCell context={item.context} userId={item.userId} />
          <div className="flex items-center gap-3 border-t pt-3">
            <Switch
              id="feedback-detail-status"
              checked={status === "processed"}
              disabled={mutationInFlight}
              onCheckedChange={() =>
                statusMutation.mutate({
                  id: item.id,
                  status: status === "processed" ? "pending" : "processed",
                })
              }
            />
            <Label htmlFor="feedback-detail-status" className="text-sm">
              {status === "processed" ? "Đã xử lý" : "Đánh dấu đã xử lý"}
            </Label>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
