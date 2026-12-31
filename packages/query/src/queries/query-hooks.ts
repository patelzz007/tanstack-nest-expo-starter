// The hooks of the queries: the endpoints that only read (GET and QUERY), and the streams. They follow the cache, which
// holds what the server last said; the server stays the source of truth.
import type { EndpointOutput, StreamEndpoint } from "@repo/contracts";
import {
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useQuery,
  type UseQueryResult,
  useSuspenseQuery,
  type UseSuspenseQueryResult,
} from "@tanstack/react-query";
import type { Context } from "react";

import { useProvided } from "../client-context.js";
import type { ApiClient } from "../client-parts.js";
import type { RequestError } from "../request-error.js";
import type { CallArgs } from "../runtime.js";
import type {
  InfiniteCallOptions,
  PageQueryCalls,
  PageQueryEndpoint,
  Pages,
  QueryCallOptions,
  QueryCalls,
  QueryEndpoint,
  SuspenseCallOptions,
} from "./query-calls.js";
import type { StreamCalls, SubscriptionCallOptions } from "./stream-calls.js";
import { type SubscriptionState, useSubscription } from "./use-subscription.js";

/** What `useQuery` returns: the data, the error, and whether it is being fetched. */
export type ReadResult<TData> = UseQueryResult<TData, RequestError>;
/** What `useSuspenseQuery` returns. Its data is always there. */
export type LoadedResult<TData> = UseSuspenseQueryResult<TData, RequestError>;
/** What `useInfiniteQuery` returns: as `ReadResult`, with the way to the next page. */
export type PagesResult<TData> = UseInfiniteQueryResult<TData, RequestError>;
/** The part of a `PagesResult` that a button for the next page needs, whatever the list holds. */
export type NextPage = Pick<UseInfiniteQueryResult, "hasNextPage" | "isFetchingNextPage" | "fetchNextPage">;

/** The hooks of a query: an endpoint that only reads. */
export interface QueryHooks<TEndpoint extends QueryEndpoint> {
  /** Reads the endpoint and follows its data in the cache. */
  useQuery<TData = EndpointOutput<TEndpoint>>(
    ...args: CallArgs<TEndpoint, QueryCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): ReadResult<TData>;
  /** As `useQuery`, but the nearest `<Suspense>` waits for the data, and an error goes to the nearest error boundary. */
  useSuspenseQuery<TData = EndpointOutput<TEndpoint>>(
    ...args: CallArgs<TEndpoint, SuspenseCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): LoadedResult<TData>;
}

/** The hooks of a query that answers with pages. */
export interface PageQueryHooks<TEndpoint extends PageQueryEndpoint> extends QueryHooks<TEndpoint> {
  /** Reads a list that grows page by page. `select: joinPages` gives its items as one array. */
  useInfiniteQuery<TData = Pages<EndpointOutput<TEndpoint>>>(
    ...args: CallArgs<TEndpoint, InfiniteCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): PagesResult<TData>;
}

/** The hooks of a stream. */
export interface StreamHooks<TEndpoint extends StreamEndpoint> {
  /**
   * Listens while the component is mounted. It connects again only when the input changes, so `onData` may be a new
   * function on every render.
   */
  useSubscription(...args: CallArgs<TEndpoint, SubscriptionCallOptions<EndpointOutput<TEndpoint>>>): SubscriptionState;
}

/** Makes the hooks of queries. Each is told where a client keeps the calls of its endpoint. */
export interface QueryHookFactory<TClient extends ApiClient> {
  query<TEndpoint extends QueryEndpoint>(find: (client: TClient) => QueryCalls<TEndpoint>): QueryHooks<TEndpoint>;
  pageQuery<TEndpoint extends PageQueryEndpoint>(find: (client: TClient) => PageQueryCalls<TEndpoint>): PageQueryHooks<TEndpoint>;
  stream<TEndpoint extends StreamEndpoint>(find: (client: TClient) => StreamCalls<TEndpoint>): StreamHooks<TEndpoint>;
}

/** Makes the hooks of queries that find their client in a context. */
export function queryHooksFor<TClient extends ApiClient>(context: Context<TClient | undefined>): QueryHookFactory<TClient> {
  /** The hooks that single results and lists share. */
  const query = <TEndpoint extends QueryEndpoint>(find: (client: TClient) => QueryCalls<TEndpoint>): QueryHooks<TEndpoint> => ({
    useQuery: <TData = EndpointOutput<TEndpoint>>(
      ...args: CallArgs<TEndpoint, QueryCallOptions<EndpointOutput<TEndpoint>, TData>>
    ): ReadResult<TData> => {
      const client = useProvided(context);
      return useQuery(find(client).queryOptions(...args), client.queryClient);
    },
    useSuspenseQuery: <TData = EndpointOutput<TEndpoint>>(
      ...args: CallArgs<TEndpoint, SuspenseCallOptions<EndpointOutput<TEndpoint>, TData>>
    ): LoadedResult<TData> => {
      const client = useProvided(context);
      return useSuspenseQuery(find(client).queryOptions(...args), client.queryClient);
    },
  });

  return {
    query,
    pageQuery: <TEndpoint extends PageQueryEndpoint>(
      find: (client: TClient) => PageQueryCalls<TEndpoint>,
    ): PageQueryHooks<TEndpoint> => ({
      ...query(find),
      useInfiniteQuery: <TData = Pages<EndpointOutput<TEndpoint>>>(
        ...args: CallArgs<TEndpoint, InfiniteCallOptions<EndpointOutput<TEndpoint>, TData>>
      ): PagesResult<TData> => {
        const client = useProvided(context);
        return useInfiniteQuery(find(client).infiniteQueryOptions(...args), client.queryClient);
      },
    }),
    stream: <TEndpoint extends StreamEndpoint>(find: (client: TClient) => StreamCalls<TEndpoint>): StreamHooks<TEndpoint> => ({
      useSubscription: (...args): SubscriptionState => useSubscription(find(useProvided(context)).subscriptionOptions(...args)),
    }),
  };
}
