import { Skeleton } from "@repo/ui/components/skeleton";
import * as React from "react";

export function SkeletonDont2Example(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-4 w-44" />
    </div>
  );
}
