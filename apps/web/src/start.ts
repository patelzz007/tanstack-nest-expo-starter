import { RequestError } from "@repo/query";
import { createSerializationAdapter } from "@tanstack/react-router";
import { createCsrfMiddleware, createStart } from "@tanstack/react-start";

/**
 * Carries a failed query from the server's render to the browser, so that both show the same error. It leaves out the
 * `cause`, which names the API's address.
 */
const requestErrorAdapter = createSerializationAdapter({
  key: "request-error",
  test: (value): value is RequestError => value instanceof RequestError,
  toSerializable: ({ reason, status, code, message, fieldErrors, requestId }) => ({
    reason,
    status,
    error: { code, message, fieldErrors, requestId },
  }),
  fromSerializable: ({ reason, status, error }): RequestError => new RequestError(reason, status, error),
});

/** Whether a request calls a server function, rather than a page or `/api`, which has a check of its own. */
export function callsServerFunction({ handlerType }: { readonly handlerType: "router" | "serverFn" }): boolean {
  return handlerType === "serverFn";
}

/** How TanStack Start runs this app, on the server and in the browser. */
export const startInstance = createStart(() => ({
  serializationAdapters: [requestErrorAdapter],
  // Start protects its server functions against other sites by itself only while this file does not exist.
  requestMiddleware: [createCsrfMiddleware({ filter: callsServerFunction })],
}));
