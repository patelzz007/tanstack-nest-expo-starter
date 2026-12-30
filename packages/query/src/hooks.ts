import type { EndpointInput, EndpointOutput, StreamEndpoint } from "@repo/contracts";
import {
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useMutation,
  type UseMutationResult,
  useQuery,
  type UseQueryResult,
  useSuspenseQuery,
  type UseSuspenseQueryResult,
} from "@tanstack/react-query";
import type { Context } from "react";

import type { ChangeCallOptions, ChangeContext, ChangeEndpoint, ChangeResultOptions } from "./changes.js";
import { useProvided } from "./client-context.js";
import type { ApiClient } from "./client-parts.js";
import type {
  InfiniteCallOptions,
  PageCalls,
  PageEndpoint,
  Pages,
  QueryCallOptions,
  ReadCalls,
  ReadEndpoint,
  SuspenseCallOptions,
} from "./reads.js";
import type { RequestError } from "./request-error.js";
import type { CallArgs } from "./runtime.js";
import type { StreamCalls, SubscriptionCallOptions } from "./subscriptions.js";
import { type SubscriptionState, useSubscription } from "./use-subscription.js";

/** What `useQuery` returns: the data, the error, and whether it is being fetched. */
export type ReadResult<TData> = UseQueryResult<TData, RequestError>;
/** What `useSuspenseQuery` returns. Its data is always there. */
export type LoadedResult<TData> = UseSuspenseQueryResult<TData, RequestError>;
/** What `useInfiniteQuery` returns: as `ReadResult`, with the way to the next page. */
export type PagesResult<TData> = UseInfiniteQueryResult<TData, RequestError>;
/** The part of a `PagesResult` that a button for the next page needs, whatever the list holds. */
export type NextPage = Pick<UseInfiniteQueryResult, "hasNextPage" | "isFetchingNextPage" | "fetchNextPage">;
/** What `useMutation` returns: the functions that make the change, and how the latest one is doing. */
export type ChangeResult<TOutput, TInput> = UseMutationResult<TOutput, RequestError, TInput, ChangeContext>;

/** The hooks of an endpoint that only reads. */
export interface ReadHooks<TEndpoint extends ReadEndpoint> {
  /** Reads the endpoint and follows its data in the cache. */
  useQuery<TData = EndpointOutput<TEndpoint>>(
    ...args: CallArgs<TEndpoint, QueryCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): ReadResult<TData>;
  /** As `useQuery`, but the nearest `<Suspense>` waits for the data, and an error goes to the nearest error boundary. */
  useSuspenseQuery<TData = EndpointOutput<TEndpoint>>(
    ...args: CallArgs<TEndpoint, SuspenseCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): LoadedResult<TData>;
}

/** The hooks of an endpoint that answers with pages. */
export interface PageHooks<TEndpoint extends PageEndpoint> extends ReadHooks<TEndpoint> {
  /** Reads a list that grows page by page. `select: joinPages` gives its items as one array. */
  useInfiniteQuery<TData = Pages<EndpointOutput<TEndpoint>>>(
    ...args: CallArgs<TEndpoint, InfiniteCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): PagesResult<TData>;
}

/** The hooks of an endpoint that changes something or receives a file. */
export interface ChangeHooks<TOutput, TInput> {
  /** Makes changes. `mutate` and `mutateAsync` stay the same functions between renders. */
  useMutation(options?: ChangeCallOptions<TOutput, TInput>): ChangeResult<TOutput, TInput>;
}

/** The hooks of a stream. */
export interface StreamHooks<TEndpoint extends StreamEndpoint> {
  /**
   * Listens while the component is mounted. It connects again only when the input changes, so `onData` may be a new
   * function on every render.
   */
  useSubscription(...args: CallArgs<TEndpoint, SubscriptionCallOptions<EndpointOutput<TEndpoint>>>): SubscriptionState;
}

/** What is needed of the calls of an endpoint to make changes with a hook. Uploads have it too. */
interface MutationCalls<TOutput, TInput> {
  mutationOptions(options?: ChangeCallOptions<TOutput, TInput>): ChangeResultOptions<TOutput, TInput>;
}

/** Makes the hooks of endpoints. Each is told where a client keeps the calls of its endpoint. */
export interface HookFactory<TClient extends ApiClient> {
  read<TEndpoint extends ReadEndpoint>(find: (client: TClient) => ReadCalls<TEndpoint>): ReadHooks<TEndpoint>;
  page<TEndpoint extends PageEndpoint>(find: (client: TClient) => PageCalls<TEndpoint>): PageHooks<TEndpoint>;
  change<TOutput, TInput>(find: (client: TClient) => MutationCalls<TOutput, TInput>): ChangeHooks<TOutput, TInput>;
  stream<TEndpoint extends StreamEndpoint>(find: (client: TClient) => StreamCalls<TEndpoint>): StreamHooks<TEndpoint>;
}

/** The hooks of a change, by its endpoint. */
export type ChangeHooksOf<TEndpoint extends ChangeEndpoint> = ChangeHooks<EndpointOutput<TEndpoint>, EndpointInput<TEndpoint>>;

/**
 * Makes hooks that find their client in a context. They belong to a constant of a module and not to the client: React
 * wants the same hook on every render, and its compiler refuses one that was reached through another hook's result.
 */
export function hooksFor<TClient extends ApiClient>(context: Context<TClient | undefined>): HookFactory<TClient> {
  /** The hooks that single results and lists share. */
  const read = <TEndpoint extends ReadEndpoint>(find: (client: TClient) => ReadCalls<TEndpoint>): ReadHooks<TEndpoint> => ({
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
    read,
    page: <TEndpoint extends PageEndpoint>(find: (client: TClient) => PageCalls<TEndpoint>): PageHooks<TEndpoint> => ({
      ...read(find),
      useInfiniteQuery: <TData = Pages<EndpointOutput<TEndpoint>>>(
        ...args: CallArgs<TEndpoint, InfiniteCallOptions<EndpointOutput<TEndpoint>, TData>>
      ): PagesResult<TData> => {
        const client = useProvided(context);
        return useInfiniteQuery(find(client).infiniteQueryOptions(...args), client.queryClient);
      },
    }),
    change: <TOutput, TInput>(find: (client: TClient) => MutationCalls<TOutput, TInput>): ChangeHooks<TOutput, TInput> => ({
      useMutation: (options): ChangeResult<TOutput, TInput> => {
        const client = useProvided(context);
        return useMutation(find(client).mutationOptions(options), client.queryClient);
      },
    }),
    stream: <TEndpoint extends StreamEndpoint>(find: (client: TClient) => StreamCalls<TEndpoint>): StreamHooks<TEndpoint> => ({
      useSubscription: (...args): SubscriptionState => useSubscription(find(useProvided(context)).subscriptionOptions(...args)),
    }),
  };
}
