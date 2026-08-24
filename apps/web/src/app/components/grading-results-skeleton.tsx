import { Card, CardContent } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

function BandCardSkeleton() {
  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-3 w-3/4" />
      </CardContent>
    </Card>
  );
}

function FeedbackPanelSkeleton() {
  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="h-3 w-2/3" />
      </CardContent>
    </Card>
  );
}

/**
 * Wait-state stand-in for GradingResults: hero band pair, two card pairs,
 * then stacked feedback/rewrite panels.
 */
export function GradingResultsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pt-6 md:space-y-5" aria-hidden="true">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <Card className="flex flex-col items-center justify-center md:col-span-4">
          <CardContent className="flex flex-col items-center gap-3 pt-6">
            <Skeleton className="size-[180px] rounded-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-20" />
          </CardContent>
        </Card>
        <Card className="md:col-span-8">
          <CardContent className="flex h-full flex-col justify-center gap-5 pt-6">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <BandCardSkeleton />
        <BandCardSkeleton />
      </div>
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <BandCardSkeleton />
        <BandCardSkeleton />
      </div>

      <FeedbackPanelSkeleton />
      <FeedbackPanelSkeleton />
      <FeedbackPanelSkeleton />
      <FeedbackPanelSkeleton />
    </div>
  );
}
