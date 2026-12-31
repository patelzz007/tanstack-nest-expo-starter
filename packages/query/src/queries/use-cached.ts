import { notifyManager } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

import { useApiClient } from "../client-context.js";
import type { ApiClient } from "../client-parts.js";

/**
 * Follows something that is in the cache, and fetches nothing: `useCached((client) => findTodo(client, id)?.locked)`.
 * As long as the cache does not change, `read` must return the same value, so not an array or object that it makes.
 */
export function useCached<TValue>(read: (client: ApiClient) => TValue): TValue {
  const client = useApiClient();
  const { queryClient } = client;
  const subscribe = useCallback(
    (onChange: () => void): (() => void) => queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
    [queryClient],
  );
  const readNow = (): TValue => read(client);

  return useSyncExternalStore(subscribe, readNow, readNow);
}
