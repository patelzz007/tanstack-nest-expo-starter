import type { Context } from "react";

import type { ApiClient } from "./client-parts.js";
import { type CommandHookFactory, commandHooksFor } from "./commands/command-hooks.js";
import { type QueryHookFactory, queryHooksFor } from "./queries/query-hooks.js";

/** Makes the hooks of endpoints: the queries' and the commands'. */
export type HookFactory<TClient extends ApiClient> = QueryHookFactory<TClient> & CommandHookFactory<TClient>;

/**
 * Makes hooks that find their client in a context. They belong to a constant of a module and not to the client: React
 * wants the same hook on every render, and its compiler refuses one that was reached through another hook's result.
 */
export function hooksFor<TClient extends ApiClient>(context: Context<TClient | undefined>): HookFactory<TClient> {
  return { ...queryHooksFor(context), ...commandHooksFor(context) };
}
