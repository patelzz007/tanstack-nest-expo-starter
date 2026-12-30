import { type EndpointOutput, type EndpointRequestInput, parseInput } from "@repo/contracts";
import {
  hashKey,
  MutationCache,
  type MutationKey,
  type MutationMeta,
  type MutationState,
  QueryCache,
  QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import type { Observable } from "rxjs";

import { online } from "./activity.js";
import { type Api, createApi } from "./api.js";
import { cachedOutputs, type CacheEditor } from "./cache-editor.js";
import { type ChangeCalls, type ChangeEndpoint, ChangeMetaSchema } from "./changes.js";
import { Connection } from "./connection.js";
import type { FetchFunction, HeadersFunction } from "./http.js";
import { type CacheEdit, PendingChanges } from "./pending-changes.js";
import type { ReadCalls, ReadEndpoint } from "./reads.js";
import { type RequestError, toRequestError } from "./request-error.js";
import type { Runtime } from "./runtime.js";

/** How long data counts as fresh. Fresh data is not fetched again when a screen opens. */
export const FRESH_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 30_000;

/** A change that failed, for the app to report. */
export interface ChangeFailure {
  readonly error: RequestError;
  /** Which change it was, such as `["todos", "update"]`. */
  readonly mutationKey: MutationKey | undefined;
}

export interface ApiClientConfig {
  /** Where the contract's paths start: `/api` in a browser, the API's own address on a server or a phone. */
  readonly baseUrl: string;
  /** Tells the user that a change failed. Not called for a change that was made with `toast: false`. */
  readonly onChangeFailed: (failure: ChangeFailure) => void;
  /** The global `fetch` unless given. */
  readonly fetch?: FetchFunction;
  /** Headers for every request, such as the ones that sign it. */
  readonly headers?: HeadersFunction;
  /** Makes a UUID. `crypto.randomUUID` unless given; Hermes does not have it, and a browser only over HTTPS or on localhost. */
  readonly createId?: () => string;
  /**
   * How long a call may take before it counts as undelivered. 30 s unless given, and longer for a batch of changes.
   * Streams and uploads have no limit.
   */
  readonly timeoutMs?: number;
}

/** A change to show before the server has confirmed it. */
export interface OptimisticChange<TEndpoint extends ChangeEndpoint> {
  /** What the endpoint was called with, with defaults filled in. */
  readonly input: EndpointRequestInput<TEndpoint>;
  /** When the change was made, in epoch milliseconds. The same each time the update runs. */
  readonly madeAt: number;
}

/**
 * Applies a change to the cached results. It can run several times for one change, each time on data without that
 * change, so it must only depend on its arguments.
 */
export type OptimisticUpdate<TEndpoint extends ChangeEndpoint> = (
  cache: CacheEditor,
  change: OptimisticChange<TEndpoint>,
) => void;

export interface ApiClient {
  readonly api: Api;
  readonly queryClient: QueryClient;
  /** Makes a UUID, for a record that the client names itself. */
  readonly createId: () => string;
  /**
   * Registers how an endpoint's change looks before the server has confirmed it. By endpoint and not by call, so that it
   * also works for a change that was made before the app restarted. Register everything before the first render.
   */
  registerOptimisticUpdate<TEndpoint extends ChangeEndpoint>(
    calls: ChangeCalls<TEndpoint>,
    update: OptimisticUpdate<TEndpoint>,
  ): void;
  /** Writes something the server has said, such as an event of a stream, into the cache. Pending changes stay visible. */
  writeServerData(edit: CacheEdit): void;
  /**
   * Every cached output of an endpoint, whatever its input: each single result, and each page of each list. It fetches
   * nothing. To follow it from a component, read it in `useCached`.
   */
  cachedOutputs<TEndpoint extends ReadEndpoint>(calls: ReadCalls<TEndpoint>): readonly EndpointOutput<TEndpoint>[];
  /** The keys of all data that a change to the resource of this key makes out of date. */
  outdatedKeys(key: QueryKey): readonly QueryKey[];
  /** Cancels every call and forgets all data and changes, for when the user signs out. */
  clear(): Promise<void>;
}

/** What is needed of a mutation to show it. */
export interface ShownMutation {
  readonly mutationId: number;
  readonly meta: MutationMeta | undefined;
  readonly options: { readonly mutationKey?: MutationKey };
  readonly state: Pick<MutationState, "variables" | "submittedAt">;
}

/** What only the other entries of this package need besides the client. */
export interface ApiClientParts {
  readonly client: ApiClient;
  /** For the calls of endpoints that `client.api` does not have. */
  readonly runtime: Runtime;
  readonly pendingChanges: PendingChanges;
  /** Shows a pending change that was restored from storage. */
  showChange(mutation: ShownMutation): void;
}

/** How the clients of a phone, a browser and the admin app differ. */
export interface ClientMode {
  readonly queuesChanges: boolean;
  readonly streamsAllowed: Observable<boolean>;
  /** How long unused data stays in memory. TanStack Query decides unless given. */
  readonly gcTime?: number;
  /** Resources that show the same records: a change to one of them makes the data of all of them out of date. */
  readonly linkedResources?: readonly string[];
}

/** The mode of a browser tab or a server render. A tab has nowhere to keep a change that waits. */
export const BROWSER_MODE: ClientMode = { queuesChanges: false, streamsAllowed: online };

/** Turns the input of a change into the update to show, or nothing when the input is wrong and will be refused. */
type PrepareUpdate = <TInput>(input: TInput, madeAt: number) => CacheEdit | undefined;

/** Builds a client and the parts of it that the other entries need. */
export function createClientParts(config: ApiClientConfig, mode: ClientMode): ApiClientParts {
  const createId = config.createId ?? ((): string => crypto.randomUUID());
  const updates = new Map<string, PrepareUpdate>();
  const settled = new WeakSet<ShownMutation>();
  const linkedKeys = (mode.linkedResources ?? []).map((resource): QueryKey => [resource]);

  /** The start of every key of the resource, and of those linked to it. */
  const outdatedKeys = (key: QueryKey): readonly QueryKey[] => {
    const own = key.slice(0, 1);
    return linkedKeys.some((linked): boolean => hashKey(linked) === hashKey(own)) ? linkedKeys : [own];
  };

  /** Shows a change right away, unless its call opted out or nobody said how. */
  const showChange = (mutation: ShownMutation): void => {
    const { mutationKey = [] } = mutation.options;
    if (!ChangeMetaSchema.parse(mutation.meta).optimistic) return;

    const { variables, submittedAt } = mutation.state;
    const edit = updates.get(mutationKey.join("."))?.(variables, submittedAt);
    if (edit !== undefined) pendingChanges.add(mutation.mutationId, edit);
  };

  // These run for every change, also for one that was restored and has no component any more.
  const mutationCache = new MutationCache({
    onMutate: (_input, mutation): void => showChange(mutation),
    onSuccess: (_data, _input, _context, mutation): void => pendingChanges.confirm(mutation.mutationId),
    onError: (error, _input, _context, mutation): void => {
      pendingChanges.reject(mutation.mutationId);

      const failure = toRequestError(error);
      const wanted = ChangeMetaSchema.parse(mutation.meta).toast && failure.reason !== "cancelled";
      if (wanted) config.onChangeFailed({ error: failure, mutationKey: mutation.options.mutationKey });
    },
    onSettled: (_data, _error, _input, _context, mutation): void => {
      const { mutationKey } = mutation.options;
      if (mutationKey === undefined) return;

      const queryKeys = outdatedKeys(mutationKey);
      // While others are under way, fetching would be repeated after each of them. Two that end at the same moment both
      // still count as pending: without `settled`, each would leave the fetching to the other.
      settled.add(mutation);
      const predicate = (other: ShownMutation): boolean => !settled.has(other);
      const isLast = queryKeys.every((key): boolean => queryClient.isMutating({ mutationKey: key, predicate }) === 0);
      const refetchType = isLast ? "active" : "none";
      for (const queryKey of queryKeys) {
        if (isLast) pendingChanges.outdateFetching(queryKey);
        void queryClient.invalidateQueries({ queryKey, refetchType });
      }
    },
  });
  const queryCache = new QueryCache({
    onSuccess: (_data, query): void => pendingChanges.onFetched(query),
  });
  queryCache.subscribe((event): void => {
    if (event.type === "updated" && event.action.type === "fetch") pendingChanges.onFetching(event.query.queryHash);
  });
  const queryClient = new QueryClient({
    mutationCache,
    queryCache,
    defaultOptions: {
      queries: { staleTime: FRESH_MS, retry: 0, ...(mode.gcTime === undefined ? {} : { gcTime: mode.gcTime }) },
    },
  });
  const pendingChanges = new PendingChanges(queryClient);

  const connection = new Connection({
    baseUrl: config.baseUrl,
    // Called as a plain function: a browser's `fetch` refuses to run as a method of another object.
    fetch: config.fetch ?? ((url, init): ReturnType<FetchFunction> => fetch(url, init)),
    headers: config.headers ?? ((): Record<string, string> => ({})),
    timeoutMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  });

  const { queuesChanges, streamsAllowed } = mode;
  const runtime: Runtime = { connection, queryClient, createId, queuesChanges, streamsAllowed, outdatedKeys };

  const client: ApiClient = {
    api: createApi(runtime),
    queryClient,
    createId,
    registerOptimisticUpdate: ({ endpoint, mutationKey }, update): void => {
      updates.set(mutationKey().join("."), (received, madeAt): CacheEdit | undefined => {
        try {
          const input = parseInput(endpoint, received);
          return (cache): void => update(cache, { input, madeAt });
        } catch {
          return undefined;
        }
      });
    },
    cachedOutputs: <TEndpoint extends ReadEndpoint>(calls: ReadCalls<TEndpoint>): EndpointOutput<TEndpoint>[] =>
      cachedOutputs(queryClient, calls),
    outdatedKeys,
    writeServerData: (edit): void => pendingChanges.writeServerData(edit),
    clear: async (): Promise<void> => {
      connection.endSession();
      pendingChanges.clear();
      await queryClient.cancelQueries();
      queryClient.clear();
    },
  };

  return { client, runtime, pendingChanges, showChange };
}

/**
 * Builds a client for a browser or for one server render. On a server make one per request: the cache holds what one
 * user may see. A change made while offline fails at once, because a browser tab has nowhere to keep it.
 */
export function createApiClient(config: ApiClientConfig): ApiClient {
  return createClientParts(config, BROWSER_MODE).client;
}
