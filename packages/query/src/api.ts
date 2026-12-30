import { contract, type ContractTree, type StreamEndpoint, type UploadEndpoint } from "@repo/contracts";

import { type CommandCalls, type CommandEndpoint, commandCalls, type UploadCalls } from "./commands/command-calls.js";
import {
  type PageQueryCalls,
  pageQueryCalls,
  type PageQueryEndpoint,
  type QueryCalls,
  queryCalls,
  type QueryEndpoint,
} from "./queries/query-calls.js";
import { type StreamCalls, streamCalls } from "./queries/stream-calls.js";
import type { Runtime } from "./runtime.js";

/**
 * The calls an endpoint has, by its kind: a query (GET or QUERY) only reads, a command (POST, PUT, PATCH, DELETE or an
 * upload) asks the server for a change, and a stream is a query that stays open.
 */
type CallsOf<TEndpoint> = TEndpoint extends StreamEndpoint
  ? StreamCalls<TEndpoint>
  : TEndpoint extends UploadEndpoint
    ? UploadCalls<TEndpoint>
    : TEndpoint extends PageQueryEndpoint
      ? PageQueryCalls<TEndpoint>
      : TEndpoint extends QueryEndpoint
        ? QueryCalls<TEndpoint>
        : TEndpoint extends CommandEndpoint
          ? CommandCalls<TEndpoint>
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
      check: queryCalls(runtime, ["health", "check"], health.check),
    },
    todos: {
      pathKey: (): readonly ["todos"] => ["todos"],
      list: pageQueryCalls(runtime, ["todos", "list"], todos.list),
      byId: queryCalls(runtime, ["todos", "byId"], todos.byId),
      search: pageQueryCalls(runtime, ["todos", "search"], todos.search),
      create: commandCalls(runtime, ["todos", "create"], todos.create),
      replace: commandCalls(runtime, ["todos", "replace"], todos.replace),
      update: commandCalls(runtime, ["todos", "update"], todos.update),
      remove: commandCalls(runtime, ["todos", "remove"], todos.remove),
      changes: streamCalls(runtime, ["todos", "changes"], todos.changes),
    },
  };
}
