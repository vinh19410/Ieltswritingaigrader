import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { questionSubmissionsQueryOptions } from "../server-state-query-options";
import { Badge } from "./ui/badge";
import { Skeleton } from "./ui/skeleton";

interface RecentAttemptsInlineProps {
  questionId: string;
}

export function RecentAttemptsInline({ questionId }: RecentAttemptsInlineProps) {
  const { data, isLoading } = useQuery(questionSubmissionsQueryOptions(questionId, 1, 3));

  if (isLoading) {
    return (
      <div className="space-y-2 mt-6">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (!data || data.items.length === 0) return null;

  return (
    <div className="mt-6 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">Recent Attempts</h3>
        <Link
          to="/submissions"
          className="text-xs text-primary hover:underline"
        >
          View all history
        </Link>
      </div>
      <div className="space-y-2">
        {data.items.map((item) => (
          <Link
            key={item.id}
            to="/submissions/$submissionId"
            params={{ submissionId: item.id }}
            className="flex items-center justify-between rounded-md border p-2.5 text-sm transition-colors hover:bg-muted/50"
          >
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">
                {new Date(item.submittedAt).toLocaleDateString()}
              </span>
              <Badge variant="outline" className="text-xs capitalize">
                {item.type}
              </Badge>
            </div>
            <span className="font-semibold">Band {item.overallBand}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
