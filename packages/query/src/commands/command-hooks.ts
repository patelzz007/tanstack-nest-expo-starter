// The hooks of the commands: the endpoints that change something (POST, PUT, PATCH and DELETE) or receive a file. A
// command is only a request: the server decides, and what was shown before it answered is replaced by what it says.
import type { EndpointInput, EndpointOutput } from "@repo/contracts";
import { useMutation, type UseMutationResult } from "@tanstack/react-query";
import type { Context } from "react";

import { useProvided } from "../client-context.js";
import type { ApiClient } from "../client-parts.js";
import type { RequestError } from "../request-error.js";
import type { CommandCallOptions, CommandContext, CommandEndpoint, CommandResultOptions } from "./command-calls.js";

/** What `useMutation` returns: the functions that make the change, and how the latest one is doing. */
export type ChangeResult<TOutput, TInput> = UseMutationResult<TOutput, RequestError, TInput, CommandContext>;

/** The hooks of a command: an endpoint that changes something or receives a file. */
export interface CommandHooks<TOutput, TInput> {
  /** Makes changes. `mutate` and `mutateAsync` stay the same functions between renders. */
  useMutation(options?: CommandCallOptions<TOutput, TInput>): ChangeResult<TOutput, TInput>;
}

/** The hooks of a command, by its endpoint. */
export type CommandHooksOf<TEndpoint extends CommandEndpoint> = CommandHooks<EndpointOutput<TEndpoint>, EndpointInput<TEndpoint>>;

/** What is needed of the calls of an endpoint to make changes with a hook. Uploads have it too. */
export interface MutationCalls<TOutput, TInput> {
  mutationOptions(options?: CommandCallOptions<TOutput, TInput>): CommandResultOptions<TOutput, TInput>;
}

/** Makes the hooks of commands. Each is told where a client keeps the calls of its endpoint. */
export interface CommandHookFactory<TClient extends ApiClient> {
  command<TOutput, TInput>(find: (client: TClient) => MutationCalls<TOutput, TInput>): CommandHooks<TOutput, TInput>;
}

/** Makes the hooks of commands that find their client in a context. */
export function commandHooksFor<TClient extends ApiClient>(context: Context<TClient | undefined>): CommandHookFactory<TClient> {
  return {
    command: <TOutput, TInput>(find: (client: TClient) => MutationCalls<TOutput, TInput>): CommandHooks<TOutput, TInput> => ({
      useMutation: (options): ChangeResult<TOutput, TInput> => {
        const client = useProvided(context);
        return useMutation(find(client).mutationOptions(options), client.queryClient);
      },
    }),
  };
}
