import type { TodoOverview } from "@repo/contracts/admin";
import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonRegion } from "@repo/ui/components/skeleton-region";
import { StatCard } from "@repo/ui/components/stat-card";
import { CircleCheck, ListTodo, Lock, Trash2 } from "lucide-react";
import type { JSX } from "react";

import type { OverviewResult } from "../application/admin-queries";
import { LatestActivity } from "./activity-panel";
import { AddedPerDay } from "./added-per-day";
import { LoadError } from "./load-error";
import { ResetTodos } from "./reset-todos";
import { TodosByStatus } from "./todos-by-status";

const STATS_GRID = "grid grid-cols-2 gap-3 lg:grid-cols-4";
const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 });

/** The numbers at the top. */
function OverviewStats({ overview }: { readonly overview: TodoOverview }): JSX.Element {
  const { total, open, done, locked, trashed, completionRate } = overview;

  return (
    <div className={STATS_GRID}>
      <StatCard label="Todos" value={String(total)} hint={`${open} to do, ${done} done`} icon={<ListTodo />} tone="blue" />
      <StatCard
        label="Completed"
        value={PERCENT.format(completionRate)}
        hint={`${done} of ${total} done`}
        icon={<CircleCheck />}
        tone="green"
      />
      <StatCard label="Locked" value={String(locked)} hint="Nobody can change these" icon={<Lock />} tone="violet" />
      <StatCard label="In the trash" value={String(trashed)} hint="Can still be restored" icon={<Trash2 />} tone="orange" />
    </div>
  );
}

/** Stands in for the numbers and the chart while they load. */
function OverviewSkeleton(): JSX.Element {
  return (
    <SkeletonRegion labels={{ loading: "Loading the overview…" }} className={STATS_GRID}>
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
      <Skeleton className="col-span-full h-72" />
    </SkeletonRegion>
  );
}

interface OverviewPanelProps {
  readonly overview: OverviewResult;
  readonly onShowActivity: () => void;
}

/**
 * How the todos are doing: the numbers, when they were added, what happened last, the todos by status, and a way to
 * start over.
 */
export function OverviewPanel({ overview, onShowActivity }: OverviewPanelProps): JSX.Element {
  const { data, error, isFetching, refetch } = overview;

  return (
    <div className="flex flex-col gap-4">
      {error === null ? null : (
        <LoadError
          title={data === undefined ? "The overview could not be loaded" : "These numbers may be out of date"}
          error={error}
          isRetrying={isFetching}
          onRetry={(): void => void refetch()}
        />
      )}
      {data === undefined && error === null ? <OverviewSkeleton /> : null}
      {data === undefined ? null : <OverviewStats overview={data} />}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data === undefined ? null : <AddedPerDay days={data.addedPerDay} />}
        <LatestActivity onShowAll={onShowActivity} />
      </div>
      <TodosByStatus />
      <ResetTodos />
    </div>
  );
}
