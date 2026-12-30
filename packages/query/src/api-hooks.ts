import type { contract, ContractTree, EndpointOutput, StreamEndpoint, UploadEndpoint } from "@repo/contracts";

import type { ChangeEndpoint, UploadInput } from "./changes.js";
import { ApiClientContext } from "./client-context.js";
import { type ChangeHooks, type ChangeHooksOf, hooksFor, type PageHooks, type ReadHooks, type StreamHooks } from "./hooks.js";
import type { PageEndpoint, ReadEndpoint } from "./reads.js";

/** The hooks an endpoint has, by its kind. */
type HooksOf<TEndpoint> = TEndpoint extends StreamEndpoint
  ? StreamHooks<TEndpoint>
  : TEndpoint extends UploadEndpoint
    ? ChangeHooks<EndpointOutput<TEndpoint>, UploadInput<TEndpoint>>
    : TEndpoint extends PageEndpoint
      ? PageHooks<TEndpoint>
      : TEndpoint extends ReadEndpoint
        ? ReadHooks<TEndpoint>
        : TEndpoint extends ChangeEndpoint
          ? ChangeHooksOf<TEndpoint>
          : undefined;

/** The hooks of every endpoint of a contract, under its own name. */
export type ApiHooksOf<TContract extends ContractTree> = {
  readonly [TResource in keyof TContract]: {
    readonly [TAction in keyof TContract[TResource]]: HooksOf<TContract[TResource][TAction]>;
  };
};

const { read, page, change, stream } = hooksFor(ApiClientContext);

/**
 * The hooks of every endpoint: `api.todos.byId.useQuery({ params: { id } })`. They use the client of the nearest
 * `ApiProvider`. Outside a component, such as in a route loader, there are no hooks; use `client.api` there.
 *
 * Written out one line per endpoint, as `createApi` is. To add an endpoint, add its line; the compiler asks for it.
 */
export const api: ApiHooksOf<typeof contract> = {
  health: {
    check: read((client) => client.api.health.check),
  },
  todos: {
    list: page((client) => client.api.todos.list),
    byId: read((client) => client.api.todos.byId),
    search: page((client) => client.api.todos.search),
    create: change((client) => client.api.todos.create),
    replace: change((client) => client.api.todos.replace),
    update: change((client) => client.api.todos.update),
    remove: change((client) => client.api.todos.remove),
    changes: stream((client) => client.api.todos.changes),
  },
};
