import { contract, type ContractTree, type StreamEndpoint, type UploadEndpoint } from "@repo/contracts";

import { type ChangeCalls, type ChangeEndpoint, changeCalls, type UploadCalls } from "./changes.js";
import { type PageCalls, pageCalls, type PageEndpoint, type ReadCalls, readCalls, type ReadEndpoint } from "./reads.js";
import type { Runtime } from "./runtime.js";
import { type StreamCalls, streamCalls } from "./subscriptions.js";

/** The calls an endpoint has, by its kind. */
type CallsOf<TEndpoint> = TEndpoint extends StreamEndpoint
  ? StreamCalls<TEndpoint>
  : TEndpoint extends UploadEndpoint
    ? UploadCalls<TEndpoint>
    : TEndpoint extends PageEndpoint
      ? PageCalls<TEndpoint>
      : TEndpoint extends ReadEndpoint
        ? ReadCalls<TEndpoint>
        : TEndpoint extends ChangeEndpoint
          ? ChangeCalls<TEndpoint>
          : undefined;

/** Every endpoint of a contract under its own name, so that one that is forgotten or misnamed fails to compile. */
export type ApiOf<TContract extends ContractTree> = {
  readonly [TResource in keyof TContract]: {
    readonly [TAction in keyof TContract[TResource]]: CallsOf<TContract[TResource][TAction]>;
  } & {
    /** The start of every key of the resource, to refresh all its data: `invalidateQueries({ queryKey: api.todos.pathKey() })`. */
    readonly pathKey: () => readonly [TResource];
  };
};

/** The endpoints that every app may call. */
export type Api = ApiOf<typeof contract>;

/**
 * Builds the calls of every endpoint: `api.todos.byId.queryOptions(...)`. Written out one line per endpoint, because a
 * loop over the contract would lose the types. To add an endpoint, add its line; the compiler asks for it.
 */
export function createApi(runtime: Runtime): Api {
  const { health, todos } = contract;

  return {
    health: {
      pathKey: (): readonly ["health"] => ["health"],
      check: readCalls(runtime, ["health", "check"], health.check),
    },
    todos: {
      pathKey: (): readonly ["todos"] => ["todos"],
      list: pageCalls(runtime, ["todos", "list"], todos.list),
      byId: readCalls(runtime, ["todos", "byId"], todos.byId),
      search: pageCalls(runtime, ["todos", "search"], todos.search),
      create: changeCalls(runtime, ["todos", "create"], todos.create),
      replace: changeCalls(runtime, ["todos", "replace"], todos.replace),
      update: changeCalls(runtime, ["todos", "update"], todos.update),
      remove: changeCalls(runtime, ["todos", "remove"], todos.remove),
      changes: streamCalls(runtime, ["todos", "changes"], todos.changes),
    },
  };
}
