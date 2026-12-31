import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonRegion } from "@repo/ui/components/skeleton-region";
import type { JSX } from "react";

/** Tells the rows apart. They never change places. */
const ROWS: readonly string[] = ["first", "second", "third", "fourth", "fifth"];

/** Stands in for a list while it loads. `label` says to a screen reader what is loading. */
export function ListSkeleton({ label }: { readonly label: string }): JSX.Element {
  return (
    <SkeletonRegion labels={{ loading: label }} className="flex flex-col gap-4 py-2">
      {ROWS.map((row): JSX.Element => (
        <div key={row} className="flex items-center gap-3">
          <Skeleton className="size-8" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton variant="text" className="h-4 w-3/5" />
            <Skeleton variant="text" className="h-3 w-24" />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}
