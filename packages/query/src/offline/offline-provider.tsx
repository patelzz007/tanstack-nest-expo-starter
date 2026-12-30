import { IsRestoringProvider, onlineManager, QueryClientProvider, useIsMutating } from "@tanstack/react-query";
import { type JSX, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { ApiProvider } from "../api-provider.js";
import type { OfflineClient } from "./offline-client.js";
import { isWaitingChange } from "./saved-state.js";

/**
 * Runs a phone's client while the app is mounted, and provides everything the hooks need: `useApi`, `useQuery`,
 * `useMutation`. Queries wait until the stored cache has been read, so a stored result is shown before it is fetched.
 */
export function OfflineProvider({
  client,
  children,
}: {
  readonly client: OfflineClient;
  readonly children: ReactNode;
}): JSX.Element {
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect((): (() => void) => client.start((): void => setIsRestoring(false)), [client]);

  return (
    <ApiProvider client={client}>
      <QueryClientProvider client={client.queryClient}>
        <IsRestoringProvider value={isRestoring}>{children}</IsRestoringProvider>
      </QueryClientProvider>
    </ApiProvider>
  );
}

/** Calls the listener when the connection comes or goes. */
function subscribeToOnline(listener: () => void): () => void {
  return onlineManager.subscribe(listener);
}

/** Whether the device is online. Not for a page that is rendered on a server, which cannot know. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeToOnline, (): boolean => onlineManager.isOnline());
}

/**
 * How many changes the server has not confirmed. They are what signing out would lose. While online a change counts for
 * the moment it takes to send it, so a banner should show the number only when offline or when it stays above 0.
 */
export function useWaitingChanges(): number {
  return useIsMutating({ predicate: isWaitingChange });
}
