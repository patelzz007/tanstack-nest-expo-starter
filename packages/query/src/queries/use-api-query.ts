import {
  type QueryKey,
  type UnusedSkipTokenInfiniteOptions,
  type UnusedSkipTokenOptions,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";

import type { Api } from "../api.js";
import { useApiClient } from "../client-context.js";
import type { RequestError } from "../request-error.js";
import type { PageCursor } from "./query-calls.js";
import type { PagesResult, ReadResult } from "./query-hooks.js";

/**
 * Reads with options that a function builds, for what the hooks of one endpoint cannot do: the input decides which of
 * several endpoints answers, or a route loader needs the very same options. The endpoints must have the same output.
 */
export function useApiQuery<TOutput, TData>(
  choose: (api: Api) => UnusedSkipTokenOptions<TOutput, RequestError, TData>,
): ReadResult<TData> {
  const { api, queryClient } = useApiClient();
  return useQuery(choose(api), queryClient);
}

/** As `useApiQuery`, for a list that grows page by page. */
export function useApiInfiniteQuery<TOutput, TData>(
  choose: (api: Api) => UnusedSkipTokenInfiniteOptions<TOutput, RequestError, TData, QueryKey, PageCursor>,
): PagesResult<TData> {
  const { api, queryClient } = useApiClient();
  return useInfiniteQuery(choose(api), queryClient);
}
