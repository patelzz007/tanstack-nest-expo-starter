import type {
  EndpointArgs,
  EndpointInput,
  EndpointOutput,
  HttpEndpoint,
  InputParts,
  Page,
  PageMeta,
  RoutePath,
} from "@repo/contracts";
import {
  type DataTag,
  type InfiniteData,
  infiniteQueryOptions,
  keepPreviousData,
  type QueryKey,
  queryOptions,
  type UnusedSkipTokenInfiniteOptions,
  type UnusedSkipTokenOptions,
} from "@tanstack/react-query";
import type { z } from "zod";

import type { RequestError } from "../request-error.js";
import { limitRetries } from "../retries.js";
import type { CallArgs, EndpointName, Runtime } from "../runtime.js";
import type { SendOptions } from "../transport/connection.js";

type QueryMethod = "GET" | "QUERY";
/** A query: an endpoint that only reads, and changes nothing. */
export type QueryEndpoint = HttpEndpoint<QueryMethod>;
/** A query that answers with one page of a list. */
export type PageQueryEndpoint = HttpEndpoint<QueryMethod, RoutePath, "page", InputParts, z.ZodType<{ meta: PageMeta }>>;

/** The position of a page. The first page has none; null and not undefined, because it must survive JSON. */
export type PageCursor = string | null;
/** The pages of a list that were fetched, in order. */
export type Pages<TOutput> = InfiniteData<TOutput, PageCursor>;

/** The items of every page in one array. Pass it as `select` when a screen does not care about pages. */
export function joinPages<TItem>({ pages }: Pages<Page<TItem>>): TItem[] {
  return pages.flatMap(({ data }): TItem[] => data);
}

/** The options in which this package differs from TanStack Query. */
interface ReadOptions {
  /** How often to try again after a failure that may pass. None unless given; a 4xx is never tried again. */
  readonly retry?: number;
  /** False sends this call on its own instead of with the others of the same moment. */
  readonly batch?: boolean;
  /** True keeps showing the result of the input before this one, with `isPlaceholderData`, until there is a new one. */
  readonly keepPrevious?: boolean;
}

/** What a call of `queryOptions` may set: everything TanStack Query has, except what the endpoint decides. */
export type QueryCallOptions<TOutput, TData> = Omit<
  UnusedSkipTokenOptions<TOutput, RequestError, TData>,
  "queryKey" | "queryFn" | "retry"
> &
  ReadOptions;

/** What a call of `useSuspenseQuery` may set. It always fetches, and shows nothing until there is data. */
export type SuspenseCallOptions<TOutput, TData> = Omit<
  QueryCallOptions<TOutput, TData>,
  "enabled" | "throwOnError" | "placeholderData" | "keepPrevious"
>;

/** What a call of `infiniteQueryOptions` may set. */
export type InfiniteCallOptions<TOutput, TData> = Omit<
  UnusedSkipTokenInfiniteOptions<TOutput, RequestError, TData, QueryKey, PageCursor>,
  "queryKey" | "queryFn" | "retry" | "initialPageParam" | "getNextPageParam"
> &
  ReadOptions;

/** What `queryOptions` returns. The tag on the key is how `getQueryData` and `setQueryData` know the type of the data. */
export type QueryResultOptions<TEndpoint extends QueryEndpoint, TData> = UnusedSkipTokenOptions<
  EndpointOutput<TEndpoint>,
  RequestError,
  TData
> & { queryKey: DataTag<QueryKey, EndpointOutput<TEndpoint>, RequestError> };

/** What `infiniteQueryOptions` returns. */
export type InfiniteResultOptions<TEndpoint extends PageQueryEndpoint, TData> = UnusedSkipTokenInfiniteOptions<
  EndpointOutput<TEndpoint>,
  RequestError,
  TData,
  QueryKey,
  PageCursor
> & { queryKey: DataTag<QueryKey, Pages<EndpointOutput<TEndpoint>>, RequestError> };

/** The calls of an endpoint that only reads. */
export interface QueryCalls<TEndpoint extends QueryEndpoint> {
  readonly endpoint: TEndpoint;
  /** The start of every key of this endpoint, for filters that cover all its inputs. */
  pathKey(): EndpointName;
  /** Calls the endpoint without the cache, outside components. */
  call(...args: CallArgs<TEndpoint, SendOptions>): Promise<EndpointOutput<TEndpoint>>;
  queryKey(...args: EndpointArgs<TEndpoint>): DataTag<QueryKey, EndpointOutput<TEndpoint>, RequestError>;
  /** For `useApiQuery`, and for the methods of the `QueryClient` such as `prefetchQuery`. */
  queryOptions<TData = EndpointOutput<TEndpoint>>(
    ...args: CallArgs<TEndpoint, QueryCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): QueryResultOptions<TEndpoint, TData>;
}

/** The calls of an endpoint that answers with pages. */
export interface PageQueryCalls<TEndpoint extends PageQueryEndpoint> extends QueryCalls<TEndpoint> {
  infiniteQueryKey(...args: EndpointArgs<TEndpoint>): DataTag<QueryKey, Pages<EndpointOutput<TEndpoint>>, RequestError>;
  /** For `useApiInfiniteQuery`, `prefetchInfiniteQuery` and the like. It asks for each page with the cursor of the page before it. */
  infiniteQueryOptions<TData = Pages<EndpointOutput<TEndpoint>>>(
    ...args: CallArgs<TEndpoint, InfiniteCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): InfiniteResultOptions<TEndpoint, TData>;
}

/** The part of a key that tells a single result from a list that grows page by page. Their data differs in form. */
export type ResultKind = "query" | "infinite";

/** The key of one result. Its last part is the input, which the cache editor reads back. */
function resultKey<TInput>(name: EndpointName, kind: ResultKind, input: TInput | undefined): QueryKey {
  return [...name, kind, input ?? {}];
}

/** Builds the calls of an endpoint that only reads. */
export function queryCalls<TEndpoint extends QueryEndpoint>(
  { connection }: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): QueryCalls<TEndpoint> {
  type Output = EndpointOutput<TEndpoint>;
  type Input = EndpointInput<TEndpoint> | undefined;

  /** Builds the options of one result, with its key, because `queryOptions` is what gives the key its type. */
  const build = <TData = Output>(
    input: Input,
    { retry, batch, keepPrevious, ...others }: QueryCallOptions<Output, TData>,
  ): QueryResultOptions<TEndpoint, TData> =>
    queryOptions<Output, RequestError, TData>({
      ...others,
      ...(keepPrevious ? { placeholderData: keepPreviousData } : {}),
      queryKey: resultKey(name, "query", input),
      queryFn: async ({ signal }): Promise<Output> => connection.send(endpoint, input, { signal, batch }),
      retry: limitRetries(retry),
    });

  return {
    endpoint,
    pathKey: (): EndpointName => name,
    call: async (...[input, options]): Promise<Output> => connection.send(endpoint, input, options ?? {}),
    queryKey: (...[input]): QueryResultOptions<TEndpoint, Output>["queryKey"] => build(input, {}).queryKey,
    queryOptions: <TData = Output>(
      ...[input, options]: CallArgs<TEndpoint, QueryCallOptions<Output, TData>>
    ): QueryResultOptions<TEndpoint, TData> => build(input, options ?? {}),
  };
}

/** Builds the calls of an endpoint that answers with pages. */
export function pageQueryCalls<TEndpoint extends PageQueryEndpoint>(
  runtime: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): PageQueryCalls<TEndpoint> {
  type Output = EndpointOutput<TEndpoint>;
  type Input = EndpointInput<TEndpoint> | undefined;

  /** Builds the options of one list. */
  const build = <TData = Pages<EndpointOutput<TEndpoint>>>(
    input: Input,
    { retry, batch, keepPrevious, ...others }: InfiniteCallOptions<Output, TData>,
  ): InfiniteResultOptions<TEndpoint, TData> =>
    infiniteQueryOptions<Output, RequestError, TData, QueryKey, PageCursor>({
      ...others,
      ...(keepPrevious ? { placeholderData: keepPreviousData } : {}),
      queryKey: resultKey(name, "infinite", input),
      queryFn: async ({ signal, pageParam }): Promise<Output> =>
        runtime.connection.send(endpoint, input, { signal, batch, cursor: pageParam ?? undefined }),
      initialPageParam: null,
      getNextPageParam: ({ meta }): PageCursor => meta.nextCursor,
      retry: limitRetries(retry),
    });

  return {
    ...queryCalls(runtime, name, endpoint),
    infiniteQueryKey: (...[input]): InfiniteResultOptions<TEndpoint, Pages<EndpointOutput<TEndpoint>>>["queryKey"] =>
      build(input, {}).queryKey,
    infiniteQueryOptions: <TData = Pages<EndpointOutput<TEndpoint>>>(
      ...[input, options]: CallArgs<TEndpoint, InfiniteCallOptions<Output, TData>>
    ): InfiniteResultOptions<TEndpoint, TData> => build(input, options ?? {}),
  };
}
