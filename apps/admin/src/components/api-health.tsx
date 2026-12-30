import type { Health } from "@repo/contracts";
import { useApi } from "@repo/query";
import { Button } from "@repo/ui/components/button";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Component, type JSX, type ReactNode, Suspense } from "react";

const SECONDS_PER_MINUTE = 60;

/** Whether the API answers, for a page whose loader waited for `api.health.check`. */
export function ApiHealth(): JSX.Element {
  const { data, isError, isFetching, refetch } = useQuery(useApi().health.check.queryOptions());

  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="status" className="text-muted-foreground">
        API status: {isError ? "unreachable" : (data?.status ?? "checking")}
      </p>
      {isError ? (
        <Button variant="outline" size="sm" loading={isFetching} onClick={(): void => void refetch()}>
          Check again
        </Button>
      ) : null}
    </div>
  );
}

/** How the API is doing and how long it has been running, in words. */
function describeHealth({ status, uptime }: Health): string {
  const minutes = Math.floor(uptime / SECONDS_PER_MINUTE);
  if (minutes === 0) return `API: ${status}, started less than a minute ago`;

  return `API: ${status}, running for ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** Takes over once the API did not answer. It follows the API from then on, and can ask again. */
function HealthAfterFailure(): JSX.Element {
  const { data, isFetching, refetch } = useQuery(useApi().health.check.queryOptions());
  if (data !== undefined) return <>{describeHealth(data)}</>;

  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      API: unreachable
      <Button variant="outline" size="sm" loading={isFetching} onClick={(): void => void refetch()}>
        Check again
      </Button>
    </span>
  );
}

/** Shows its content, or what follows a failure once that has failed. */
class HealthBoundary extends Component<{ readonly children: ReactNode }, { readonly hasFailed: boolean }> {
  public override readonly state = { hasFailed: false };

  /** Remembers the failure. The query itself holds the reason. */
  public static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }

  public override render(): ReactNode {
    return this.state.hasFailed ? <HealthAfterFailure /> : this.props.children;
  }
}

/** Waits for the answer of the API and describes it. */
function Uptime(): string {
  const { data } = useSuspenseQuery(useApi().health.check.queryOptions());
  return describeHealth(data);
}

/**
 * Whether the API answers, for a page that does not wait for it: the loader starts `api.health.check` without awaiting
 * it, and the server sends the answer after the rest of the page.
 */
export function StreamedApiHealth(): JSX.Element {
  return (
    <p className="text-sm text-muted-foreground">
      <HealthBoundary>
        <Suspense fallback="API: checking…">
          <Uptime />
        </Suspense>
      </HealthBoundary>
    </p>
  );
}
