import type {
  Endpoint,
  EndpointArgs,
  EndpointInput,
  EndpointOutput,
  HttpEndpoint,
  InputParts,
  PageMeta,
  RoutePath,
} from "@repo/contracts";
import {
  type DataTag,
  type InfiniteData,
  infiniteQueryOptions,
  type QueryKey,
  queryOptions,
  type UnusedSkipTokenInfiniteOptions,
  type UnusedSkipTokenOptions,
} from "@tanstack/react-query";
import type { z } from "zod";

import type { SendOptions } from "./connection.js";
import type { RequestError } from "./request-error.js";
import { limitRetries } from "./retries.js";
import type { CallArgs, EndpointName, Runtime } from "./runtime.js";

type ReadMethod = "GET" | "QUERY";
/** An endpoint that changes nothing. */
export type ReadEndpoint = HttpEndpoint<ReadMethod>;
/** An endpoint that answers with one page of a list. */
export type PageEndpoint = HttpEndpoint<ReadMethod, RoutePath, "page", InputParts, z.ZodType<{ meta: PageMeta }>>;

/** The position of a page. The first page has none; null and not undefined, because it must survive JSON. */
export type PageCursor = string | null;
type Pages<TEndpoint extends Endpoint> = InfiniteData<EndpointOutput<TEndpoint>, PageCursor>;

/** The options in which this package differs from TanStack Query. */
interface ReadOptions {
  /** How often to try again after a failure that may pass. None unless given; a 4xx is never tried again. */
  readonly retry?: number;
  /** False sends this call on its own instead of with the others of the same moment. */
  readonly batch?: boolean;
}

/** What a call of `queryOptions` may set: everything TanStack Query has, except what the endpoint decides. */
export type QueryCallOptions<TOutput, TData> = Omit<
  UnusedSkipTokenOptions<TOutput, RequestError, TData>,
  "queryKey" | "queryFn" | "retry"
> &
  ReadOptions;

/** What a call of `infiniteQueryOptions` may set. */
export type InfiniteCallOptions<TOutput, TData> = Omit<
  UnusedSkipTokenInfiniteOptions<TOutput, RequestError, TData, QueryKey, PageCursor>,
  "queryKey" | "queryFn" | "retry" | "initialPageParam" | "getNextPageParam"
> &
  ReadOptions;

/** What `queryOptions` returns. The tag on the key is how `getQueryData` and `setQueryData` know the type of the data. */
export type QueryResultOptions<TEndpoint extends ReadEndpoint, TData> = UnusedSkipTokenOptions<
  EndpointOutput<TEndpoint>,
  RequestError,
  TData
> & { queryKey: DataTag<QueryKey, EndpointOutput<TEndpoint>, RequestError> };

/** What `infiniteQueryOptions` returns. */
export type InfiniteResultOptions<TEndpoint extends PageEndpoint, TData> = UnusedSkipTokenInfiniteOptions<
  EndpointOutput<TEndpoint>,
  RequestError,
  TData,
  QueryKey,
  PageCursor
> & { queryKey: DataTag<QueryKey, Pages<TEndpoint>, RequestError> };

/** The calls of an endpoint that only reads. */
export interface ReadCalls<TEndpoint extends ReadEndpoint> {
  readonly endpoint: TEndpoint;
  /** The start of every key of this endpoint, for filters that cover all its inputs. */
  pathKey(): EndpointName;
  /** Calls the endpoint without the cache, outside components. */
  call(...args: CallArgs<TEndpoint, SendOptions>): Promise<EndpointOutput<TEndpoint>>;
  queryKey(...args: EndpointArgs<TEndpoint>): DataTag<QueryKey, EndpointOutput<TEndpoint>, RequestError>;
  /** For `useQuery`, `useSuspenseQuery`, `prefetchQuery` and the like. */
  queryOptions<TData = EndpointOutput<TEndpoint>>(
    ...args: CallArgs<TEndpoint, QueryCallOptions<EndpointOutput<TEndpoint>, TData>>
  ): QueryResultOptions<TEndpoint, TData>;
}

/** The calls of an endpoint that answers with pages. */
export interface PageCalls<TEndpoint extends PageEndpoint> extends ReadCalls<TEndpoint> {
  infiniteQueryKey(...args: EndpointArgs<TEndpoint>): DataTag<QueryKey, Pages<TEndpoint>, RequestError>;
  /** For `useInfiniteQuery` and the like. It asks for each page with the cursor of the page before it. */
  infiniteQueryOptions<TData = Pages<TEndpoint>>(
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
export function readCalls<TEndpoint extends ReadEndpoint>(
  { connection }: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): ReadCalls<TEndpoint> {
  type Output = EndpointOutput<TEndpoint>;
  type Input = EndpointInput<TEndpoint> | undefined;

  /** Builds the options of one result, with its key, because `queryOptions` is what gives the key its type. */
  const build = <TData = Output>(
    input: Input,
    { retry, batch, ...others }: QueryCallOptions<Output, TData>,
  ): QueryResultOptions<TEndpoint, TData> =>
    queryOptions<Output, RequestError, TData>({
      ...others,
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
export function pageCalls<TEndpoint extends PageEndpoint>(
  runtime: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): PageCalls<TEndpoint> {
  type Output = EndpointOutput<TEndpoint>;
  type Input = EndpointInput<TEndpoint> | undefined;

  /** Builds the options of one list. */
  const build = <TData = Pages<TEndpoint>>(
    input: Input,
    { retry, batch, ...others }: InfiniteCallOptions<Output, TData>,
  ): InfiniteResultOptions<TEndpoint, TData> =>
    infiniteQueryOptions<Output, RequestError, TData, QueryKey, PageCursor>({
      ...others,
      queryKey: resultKey(name, "infinite", input),
      queryFn: async ({ signal, pageParam }): Promise<Output> =>
        runtime.connection.send(endpoint, input, { signal, batch, cursor: pageParam ?? undefined }),
      initialPageParam: null,
      getNextPageParam: ({ meta }): PageCursor => meta.nextCursor,
      retry: limitRetries(retry),
    });

  return {
    ...readCalls(runtime, name, endpoint),
    infiniteQueryKey: (...[input]): InfiniteResultOptions<TEndpoint, Pages<TEndpoint>>["queryKey"] => build(input, {}).queryKey,
    infiniteQueryOptions: <TData = Pages<TEndpoint>>(
      ...[input, options]: CallArgs<TEndpoint, InfiniteCallOptions<Output, TData>>
    ): InfiniteResultOptions<TEndpoint, TData> => build(input, options ?? {}),
  };
}
