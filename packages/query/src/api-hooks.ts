import type { contract, ContractTree, EndpointOutput, StreamEndpoint, UploadEndpoint } from "@repo/contracts";

import { ApiClientContext } from "./client-context.js";
import type { CommandEndpoint, UploadInput } from "./commands/command-calls.js";
import { type CommandHooks, type CommandHooksOf } from "./commands/command-hooks.js";
import { hooksFor } from "./hooks.js";
import type { PageQueryEndpoint, QueryEndpoint } from "./queries/query-calls.js";
import type { PageQueryHooks, QueryHooks, StreamHooks } from "./queries/query-hooks.js";

/** The hooks an endpoint has, by its kind, as in `CallsOf`: a query reads, a command changes, a stream follows. */
type HooksOf<TEndpoint> = TEndpoint extends StreamEndpoint
  ? StreamHooks<TEndpoint>
  : TEndpoint extends UploadEndpoint
    ? CommandHooks<EndpointOutput<TEndpoint>, UploadInput<TEndpoint>>
    : TEndpoint extends PageQueryEndpoint
      ? PageQueryHooks<TEndpoint>
      : TEndpoint extends QueryEndpoint
        ? QueryHooks<TEndpoint>
        : TEndpoint extends CommandEndpoint
          ? CommandHooksOf<TEndpoint>
          : undefined;

/** The hooks of every endpoint of a contract, under its own name. */
export type ApiHooksOf<TContract extends ContractTree> = {
  readonly [TResource in keyof TContract]: {
    readonly [TAction in keyof TContract[TResource]]: HooksOf<TContract[TResource][TAction]>;
  };
};

const { query, pageQuery, command, stream } = hooksFor(ApiClientContext);

/**
 * The hooks of every endpoint: `api.todos.byId.useQuery({ params: { id } })`. They use the client of the nearest
 * `ApiProvider`. Outside a component, such as in a route loader, there are no hooks; use `client.api` there.
 *
 * Written out one line per endpoint, as `createApi` is. To add an endpoint, add its line; the compiler asks for it.
 */
export const api: ApiHooksOf<typeof contract> = {
  health: {
    check: query((client) => client.api.health.check),
  },
  todos: {
    list: pageQuery((client) => client.api.todos.list),
    byId: query((client) => client.api.todos.byId),
    search: pageQuery((client) => client.api.todos.search),
    create: command((client) => client.api.todos.create),
    replace: command((client) => client.api.todos.replace),
    update: command((client) => client.api.todos.update),
    remove: command((client) => client.api.todos.remove),
    changes: stream((client) => client.api.todos.changes),
  },
};
