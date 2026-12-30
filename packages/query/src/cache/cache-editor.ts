import { type EndpointOutput, type EndpointRequestInput, parseInput } from "@repo/contracts";
import type { DataTag, Query, QueryClient, QueryKey, QueryState } from "@tanstack/react-query";

import type { Pages, QueryCalls, QueryEndpoint, ResultKind } from "../queries/query-calls.js";
import type { RequestError } from "../request-error.js";

/** Where a cached output came from. */
export interface OutputPlace<TEndpoint extends QueryEndpoint> {
  /** What was asked for, so that a change can be left out of a list whose filters it does not match. */
  readonly input: EndpointRequestInput<TEndpoint>;
  /** The position of the page in a list that grows page by page. Always 0 for a single result. */
  readonly page: number;
  /** Every page of that list as it was before this change, or the single result. */
  readonly pages: readonly EndpointOutput<TEndpoint>[];
}

/** Changes one cached output. Returning the same object leaves the cache alone. */
export type OutputChange<TEndpoint extends QueryEndpoint> = (
  output: EndpointOutput<TEndpoint>,
  place: OutputPlace<TEndpoint>,
) => EndpointOutput<TEndpoint>;

/** What is needed of a cached result to bring it back. */
export type CachedState = Pick<QueryState, "data" | "dataUpdatedAt" | "status">;

/** What is needed of a cached result to replace its data. */
export interface CachedQuery extends Pick<Query, "queryKey" | "queryHash" | "invalidate"> {
  readonly state: CachedState & Pick<QueryState, "isInvalidated" | "fetchMeta">;
}

/** Replaces the data of a result and nothing else: how old it is and whether it is stale stay as they were. */
export function writeData<TData>(client: QueryClient, query: CachedQuery, data: TData): void {
  const { dataUpdatedAt, isInvalidated } = query.state;
  // Not `query.setState`: only this also changes what a cancelled fetch goes back to.
  client.setQueryData<TData>(query.queryKey, (): TData => data, { updatedAt: dataUpdatedAt });
  if (isInvalidated) query.invalidate();
}

/** Every cached output of an endpoint, whatever its input: each single result, and each page of each list. */
export function cachedOutputs<TEndpoint extends QueryEndpoint>(
  client: QueryClient,
  calls: QueryCalls<TEndpoint>,
): EndpointOutput<TEndpoint>[] {
  type Output = EndpointOutput<TEndpoint>;
  /** Reads the data of every result of one kind. A result that is still being fetched has none. */
  const readKind = <TData>(kind: ResultKind): TData[] =>
    client
      .getQueriesData<TData>({ queryKey: [...calls.pathKey(), kind] })
      .flatMap(([, data]): TData[] => (data === undefined ? [] : [data]));

  return [...readKind<Output>("query"), ...readKind<Pages<Output>>("infinite").flatMap(({ pages }): Output[] => pages)];
}

/** Changes cached results by endpoint, whatever the inputs they were asked with. */
export class CacheEditor {
  public constructor(
    private readonly client: QueryClient,
    /** Called before a result is changed, with the state it still has. */
    private readonly beforeWrite?: (queryHash: string, state: CachedState) => void,
    /** Leaves every result alone but the one with this hash. */
    private readonly onlyHash?: string,
  ) {}

  /** Changes every cached output of an endpoint: each single result, and each page of each list. */
  public edit<TEndpoint extends QueryEndpoint>(calls: QueryCalls<TEndpoint>, change: OutputChange<TEndpoint>): void {
    type Output = EndpointOutput<TEndpoint>;

    this.editResults(calls, "query", (output: Output, input): Output => change(output, { input, page: 0, pages: [output] }));
    this.editResults(calls, "infinite", (list: Pages<Output>, input): Pages<Output> => {
      const pages = list.pages.map((output, page): Output => change(output, { input, page, pages: list.pages }));
      return pages.every((output, page): boolean => output === list.pages.at(page)) ? list : { ...list, pages };
    });
  }

  /** Stores a result that nobody has asked for yet, such as the detail of a new record. Existing data stays. */
  public seed<TOutput>(queryKey: DataTag<QueryKey, TOutput, RequestError>, output: NoInfer<TOutput>): void {
    const key: QueryKey = queryKey;
    const options = this.client.defaultQueryOptions({ queryKey: key });
    if (!this.mayChange(options.queryHash)) return;

    const { queryHash, state } = this.client.getQueryCache().build(this.client, options);
    if (state.data !== undefined) return;

    this.beforeWrite?.(queryHash, state);
    this.client.setQueryData<TOutput>(key, (): TOutput => output);
  }

  /** Whether this editor may touch the result with this hash. */
  private mayChange(queryHash: string): boolean {
    return this.onlyHash === undefined || this.onlyHash === queryHash;
  }

  /** Changes the data of every result of one kind. */
  private editResults<TEndpoint extends QueryEndpoint, TData>(
    calls: QueryCalls<TEndpoint>,
    kind: ResultKind,
    change: (data: TData, input: EndpointRequestInput<TEndpoint>) => TData,
  ): void {
    for (const query of this.client.getQueryCache().findAll({ queryKey: [...calls.pathKey(), kind] })) {
      if (!this.mayChange(query.queryHash)) continue;

      const before = this.client.getQueryData<TData>(query.queryKey);
      if (before === undefined) continue;

      const after = change(before, parseInput(calls.endpoint, query.queryKey.at(-1)));
      if (after === before) continue;

      this.beforeWrite?.(query.queryHash, query.state);
      writeData(this.client, query, after);
    }
  }
}
