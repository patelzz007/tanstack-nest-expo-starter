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
import { cachedOutputs, type CacheEditor } from "./cache/cache-editor.js";
import { type CacheEdit, PendingChanges } from "./cache/pending-changes.js";
import { type CommandCalls, type CommandEndpoint, CommandMetaSchema } from "./commands/command-calls.js";
import type { ChangeFailureNotifier, CreateId, FetchFunction, HeadersFunction } from "./ports.js";
import type { QueryCalls, QueryEndpoint } from "./queries/query-calls.js";
import { toRequestError } from "./request-error.js";
import type { Runtime } from "./runtime.js";
import { Connection } from "./transport/connection.js";

/** How long data counts as fresh. Fresh data is not fetched again when a screen opens. */
export const FRESH_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 30_000;

/** What an app says when it makes a client. A port that it leaves open gets the adapter of a browser and a server. */
export interface ApiClientConfig {
  /** Where the contract's paths start: `/api` in a browser, the API's own address on a server or a phone. */
  readonly baseUrl: string;
  /** Tells the user that a change failed. Not called for a change that was made with `toast: false`. */
  readonly onChangeFailed: ChangeFailureNotifier;
  /** The global `fetch` unless given. */
  readonly fetch?: FetchFunction;
  /** Headers for every request, such as the ones that sign it. */
  readonly headers?: HeadersFunction;
  /** Makes a UUID. `crypto.randomUUID` unless given; Hermes does not have it, and a browser only over HTTPS or on localhost. */
  readonly createId?: CreateId;
  /**
   * How long a call may take before it counts as undelivered. 30 s unless given, and longer for a batch of changes.
   * Streams and uploads have no limit.
   */
  readonly timeoutMs?: number;
}

/** The ports a client cannot do without. Where a client is made, each is given the adapter of its platform. */
export interface ClientPorts {
  readonly fetch: FetchFunction;
  readonly headers: HeadersFunction;
  readonly createId: CreateId;
}

/** What the core of a client is built from: the app's settings, with an adapter for every port. */
export type ClientWiring = ApiClientConfig & ClientPorts;

/** A change to show before the server has confirmed it. */
export interface OptimisticChange<TEndpoint extends CommandEndpoint> {
  /** What the endpoint was called with, with defaults filled in. */
  readonly input: EndpointRequestInput<TEndpoint>;
  /** When the change was made, in epoch milliseconds. The same each time the update runs. */
  readonly madeAt: number;
}

/**
 * Applies a change to the cached results. It can run several times for one change, each time on data without that
 * change, so it must only depend on its arguments.
 */
export type OptimisticUpdate<TEndpoint extends CommandEndpoint> = (
  cache: CacheEditor,
  change: OptimisticChange<TEndpoint>,
) => void;

export interface ApiClient {
  readonly api: Api;
  readonly queryClient: QueryClient;
  /** Makes a UUID, for a record that the client names itself. */
  readonly createId: CreateId;
  /**
   * Registers how an endpoint's change looks before the server has confirmed it. By endpoint and not by call, so that it
   * also works for a change that was made before the app restarted. Register everything before the first render.
   */
  registerOptimisticUpdate<TEndpoint extends CommandEndpoint>(
    calls: CommandCalls<TEndpoint>,
    update: OptimisticUpdate<TEndpoint>,
  ): void;
  /** Writes something the server has said, such as an event of a stream, into the cache. Pending changes stay visible. */
  writeServerData(edit: CacheEdit): void;
  /**
   * Every cached output of an endpoint, whatever its input: each single result, and each page of each list. It fetches
   * nothing. To follow it from a component, read it in `useCached`.
   */
  cachedOutputs<TEndpoint extends QueryEndpoint>(calls: QueryCalls<TEndpoint>): readonly EndpointOutput<TEndpoint>[];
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

/**
 * The mode of a browser tab or a server render. A tab has nowhere to keep a change that waits. The todos and the todos
 * grid show the same records, so a change to one todo refreshes the grid's pages, and a bulk change the todos.
 */
export const BROWSER_MODE: ClientMode = { queuesChanges: false, streamsAllowed: online, linkedResources: ["todos", "todoGrid"] };

/** Turns the input of a change into the update to show, or nothing when the input is wrong and will be refused. */
type PrepareUpdate = <TInput>(input: TInput, madeAt: number) => CacheEdit | undefined;

/**
 * Builds a client and the parts of it that the other entries need. It is given every port's adapter and picks none
 * itself: that happens where a client is made, such as in `createApiClient`.
 */
export function createClientParts(wiring: ClientWiring, mode: ClientMode): ApiClientParts {
  const { createId } = wiring;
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
    if (!CommandMetaSchema.parse(mutation.meta).optimistic) return;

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
      const wanted = CommandMetaSchema.parse(mutation.meta).toast && failure.reason !== "cancelled";
      if (wanted) wiring.onChangeFailed({ error: failure, mutationKey: mutation.options.mutationKey });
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

  const { baseUrl, fetch, headers, timeoutMs = DEFAULT_TIMEOUT_MS } = wiring;
  const connection = new Connection({ baseUrl, fetch, headers, timeoutMs });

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
    cachedOutputs: <TEndpoint extends QueryEndpoint>(calls: QueryCalls<TEndpoint>): EndpointOutput<TEndpoint>[] =>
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
