import type { Activity } from "@repo/contracts/admin";
import type { RequestError } from "@repo/query";
import { AnalyticsPanel } from "@repo/ui/components/analytics-panel";
import { Button } from "@repo/ui/components/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@repo/ui/components/empty";
import type { UseInfiniteQueryResult } from "@tanstack/react-query";
import { History } from "lucide-react";
import type { JSX } from "react";

import { ActivityList } from "./activity-entry";
import { ListSkeleton } from "./list-skeleton";
import { LoadError } from "./load-error";
import { useActivity } from "./model/admin-queries";
import { MoreButton } from "./more-button";

/** How many entries the overview shows. */
const LATEST_COUNT = 5;

interface ActivityContentProps {
  readonly log: UseInfiniteQueryResult<Activity[], RequestError>;
  /** How many entries to show at most. All that were fetched unless given. */
  readonly limit?: number;
}

/** The entries, or what there is to say in their place. */
function ActivityContent({ log, limit }: ActivityContentProps): JSX.Element {
  const { data, error, isFetching, refetch } = log;

  return (
    <div className="flex flex-col gap-4">
      {error === null ? null : (
        <LoadError
          title={data === undefined ? "The activity could not be loaded" : "This activity may be out of date"}
          error={error}
          isRetrying={isFetching}
          onRetry={(): void => void refetch()}
        />
      )}
      {data === undefined && error === null ? <ListSkeleton label="Loading the activity…" /> : null}
      {data?.length === 0 ? (
        <Empty className="p-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Nothing has happened yet</EmptyTitle>
            <EmptyDescription>Every change to a todo appears here, from whichever app it is made.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
      {data === undefined || data.length === 0 ? null : <ActivityList entries={data.slice(0, limit)} />}
    </div>
  );
}

/** The latest changes, for the overview, with a way to all of them. */
export function LatestActivity({ onShowAll }: { readonly onShowAll: () => void }): JSX.Element {
  return (
    <AnalyticsPanel
      title="Latest activity"
      actions={
        <Button variant="outline" size="sm" onClick={onShowAll}>
          Show all
        </Button>
      }
    >
      <ActivityContent log={useActivity()} limit={LATEST_COUNT} />
    </AnalyticsPanel>
  );
}

/** Everything that happened to the todos, page by page, the newest first. */
export function ActivityPanel(): JSX.Element {
  const log = useActivity();

  return (
    <AnalyticsPanel
      title="Activity"
      description="Every change from the web, mobile and admin apps. The API keeps the latest 1000 until it restarts."
    >
      <div className="flex flex-col gap-4">
        <ActivityContent log={log} />
        <MoreButton list={log}>Show earlier activity</MoreButton>
      </div>
    </AnalyticsPanel>
  );
}
