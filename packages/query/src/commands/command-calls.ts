import {
  type Endpoint,
  type EndpointInput,
  type EndpointOutput,
  type HttpEndpoint,
  IdempotencyKeySchema,
  needsIdempotencyKey,
  type UploadEndpoint,
} from "@repo/contracts";
import { type MutationFunctionContext, type MutationScope, onlineManager, type UseMutationOptions } from "@tanstack/react-query";
import { z } from "zod";

import type { UploadFile } from "../ports.js";
import { offline, type RequestError } from "../request-error.js";
import { limitRetries } from "../retries.js";
import type { CallArgs, EndpointName, Runtime } from "../runtime.js";
import type { SendOptions } from "../transport/connection.js";

/**
 * A command: an endpoint that asks the server to change something. An upload is one too. The server decides; what the
 * cache shows before it has answered is a guess that its answer replaces.
 */
export type CommandEndpoint = HttpEndpoint<"POST" | "PUT" | "PATCH" | "DELETE">;

/** What an upload is called with: the endpoint's input, if it has any, and the file. */
export type UploadInput<TEndpoint extends UploadEndpoint> = EndpointInput<TEndpoint> & { readonly file: UploadFile };

/** Changes that may wait share this scope, which makes TanStack Query run them one at a time, in the order they were made. */
export const QUEUE_SCOPE: MutationScope = { id: "queued-changes" };

/**
 * What is stored with a change besides its input. It is in the mutation's `meta`, because that is saved with a waiting
 * change, so that a change sent after a restart still behaves as its caller asked.
 */
export const CommandMetaSchema = z
  .object({
    batch: z.boolean().default(true),
    optimistic: z.boolean().default(true),
    toast: z.boolean().default(true),
    /** Only on a change restored from storage. Until then the key is in the mutation's context. */
    idempotencyKey: IdempotencyKeySchema.optional(),
  })
  .prefault({});

/** What TanStack Query keeps for one change while it is under way. */
export const CommandContextSchema = z.object({ idempotencyKey: IdempotencyKeySchema.optional() });
export type CommandContext = z.infer<typeof CommandContextSchema>;

/** What a call of `mutationOptions` may set. */
export type CommandCallOptions<TOutput, TInput> = Omit<
  UseMutationOptions<TOutput, RequestError, TInput, CommandContext>,
  "mutationKey" | "mutationFn" | "onMutate" | "retry" | "scope" | "networkMode" | "meta"
> & {
  /** How often to try again after a failure that may pass. None unless given; a 4xx is never tried again. */
  readonly retry?: number;
  /** False sends this change on its own instead of with the others of the same moment. */
  readonly batch?: boolean;
  /** False waits for the server before showing the change. */
  readonly optimistic?: boolean;
  /** False keeps a failure from being reported, for a form that shows the error itself. */
  readonly toast?: boolean;
};

/** What `mutationOptions` returns. */
export type CommandResultOptions<TOutput, TInput> = UseMutationOptions<TOutput, RequestError, TInput, CommandContext> & {
  mutationKey: EndpointName;
};

/** The calls of an endpoint that changes something. */
export interface CommandCalls<TEndpoint extends CommandEndpoint> {
  readonly endpoint: TEndpoint;
  mutationKey(): EndpointName;
  /** Calls the endpoint directly: no optimistic update, no refresh of cached data and no report of a failure. */
  call(...args: CallArgs<TEndpoint, SendOptions>): Promise<EndpointOutput<TEndpoint>>;
  /** What the hook makes a change with. */
  mutationOptions(
    options?: CommandCallOptions<EndpointOutput<TEndpoint>, EndpointInput<TEndpoint>>,
  ): CommandResultOptions<EndpointOutput<TEndpoint>, EndpointInput<TEndpoint>>;
}

/** The calls of an endpoint that receives a file. */
export interface UploadCalls<TEndpoint extends UploadEndpoint> {
  readonly endpoint: TEndpoint;
  mutationKey(): EndpointName;
  call(input: UploadInput<TEndpoint>, options?: SendOptions): Promise<EndpointOutput<TEndpoint>>;
  /** What the hook makes a change with. */
  mutationOptions(
    options?: CommandCallOptions<EndpointOutput<TEndpoint>, UploadInput<TEndpoint>>,
  ): CommandResultOptions<EndpointOutput<TEndpoint>, UploadInput<TEndpoint>>;
}

/** What stays the same over every attempt to send one change. */
interface Attempt {
  readonly idempotencyKey: string | undefined;
  /** Ends the change when the user it belongs to signs out, even if it is waiting for its next attempt. */
  readonly signal: AbortSignal;
}

/**
 * Builds the `mutationOptions` of an endpoint, and registers what a change needs to run without them: a change that was
 * restored from storage has only its key and its input, because functions cannot be stored.
 */
function buildMutationOptions<TOutput, TInput>(
  { connection, createId, queryClient, queuesChanges }: Runtime,
  name: EndpointName,
  endpoint: Endpoint,
  send: (input: TInput, options: SendOptions) => Promise<TOutput>,
): (options?: CommandCallOptions<TOutput, TInput>) => CommandResultOptions<TOutput, TInput> {
  const waits = queuesChanges && endpoint.queueable;
  // By the context object, because TanStack Query passes the same one to every step of one change.
  const attempts = new WeakMap<MutationFunctionContext, Attempt>();

  /** Fixes the key and the session of a change, so that all its attempts are recognisably one change. */
  const begin = (context: MutationFunctionContext, key?: string): Attempt => {
    const idempotencyKey = needsIdempotencyKey(endpoint.method) ? (key ?? createId()) : undefined;
    const attempt = { idempotencyKey, signal: connection.sessionSignal };
    attempts.set(context, attempt);
    return attempt;
  };

  /** Builds the options that do not depend on the call. */
  const build = (retry?: number): CommandResultOptions<TOutput, TInput> => {
    const mayRetry = limitRetries(retry);

    return {
      mutationKey: name,
      mutationFn: async (input, context): Promise<TOutput> => {
        if (!waits && !onlineManager.isOnline()) throw offline();

        const meta = CommandMetaSchema.parse(context.meta);
        const { idempotencyKey, signal } = attempts.get(context) ?? begin(context, meta.idempotencyKey);
        return send(input, { idempotencyKey, signal, batch: meta.batch });
      },
      // The returned key is stored with the change. `mutationFn` is not given it, hence `attempts`.
      onMutate: (_input, context): CommandContext => ({ idempotencyKey: begin(context).idempotencyKey }),
      // A change that may wait is held back while offline. Any other must start, so that it can fail at once.
      networkMode: waits ? "online" : "always",
      // A change that may wait also survives a connection that drops, or a server that is away, while it is being sent:
      // nobody refused it.
      retry: (failures, error): boolean => (waits && error.undecided) || mayRetry(failures, error),
      ...(waits ? { scope: QUEUE_SCOPE } : {}),
    };
  };

  const { mutationKey, ...defaults } = build();
  queryClient.setMutationDefaults(mutationKey, defaults);

  return ({ retry, batch, optimistic, toast, ...others } = {}): CommandResultOptions<TOutput, TInput> => ({
    ...others,
    ...build(retry),
    meta: { batch, optimistic, toast },
  });
}

/** Builds the calls of an endpoint that changes something. */
export function commandCalls<TEndpoint extends CommandEndpoint>(
  runtime: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): CommandCalls<TEndpoint> {
  type Output = EndpointOutput<TEndpoint>;
  type Input = EndpointInput<TEndpoint>;
  const { connection, createId } = runtime;

  return {
    endpoint,
    mutationKey: (): EndpointName => name,
    call: async (...[input, options]): Promise<Output> => {
      const key = needsIdempotencyKey(endpoint.method) ? { idempotencyKey: createId() } : {};
      return connection.send(endpoint, input, { ...key, ...options });
    },
    mutationOptions: buildMutationOptions(runtime, name, endpoint, async (input: Input, options): Promise<Output> =>
      connection.send(endpoint, input, options),
    ),
  };
}

/** Builds the calls of an endpoint that receives a file. */
export function uploadCalls<TEndpoint extends UploadEndpoint>(
  runtime: Runtime,
  name: EndpointName,
  endpoint: TEndpoint,
): UploadCalls<TEndpoint> {
  type Output = EndpointOutput<TEndpoint>;
  type Input = UploadInput<TEndpoint>;
  const { connection, createId } = runtime;

  return {
    endpoint,
    mutationKey: (): EndpointName => name,
    call: async (input: Input, options): Promise<Output> =>
      connection.upload(endpoint, input, input.file, { idempotencyKey: createId(), ...options }),
    mutationOptions: buildMutationOptions(runtime, name, endpoint, async (input: Input, options): Promise<Output> =>
      connection.upload(endpoint, input, input.file, options),
    ),
  };
}
