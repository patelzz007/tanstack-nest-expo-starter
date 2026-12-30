import { type OfflineClient, OfflineProvider, useOnline, useWaitingChanges } from "@repo/query/offline";
import type { JSX, ReactNode } from "react";

/** Puts the client of a phone around the app. Queries wait until what was stored has been read. */
export function AppData({ client, children }: { readonly client: OfflineClient; readonly children: ReactNode }): JSX.Element {
  return <OfflineProvider client={client}>{children}</OfflineProvider>;
}

/** Says that changes are waiting. A screen needs nothing else for them: `useMutation` is the same as online. */
export function OfflineSign(): JSX.Element | null {
  const isOnline = useOnline();
  const waiting = useWaitingChanges();
  if (isOnline) return null;

  return <p role="status">Offline. {waiting} waiting to be sent.</p>;
}

/** Signs out. Clearing also forgets changes that were not sent, so ask first when there are any. */
export function ClearData({
  client,
  confirm,
}: {
  readonly client: OfflineClient;
  readonly confirm: (text: string) => boolean;
}): JSX.Element {
  const waiting = useWaitingChanges();
  const clear = (): void => {
    if (waiting === 0 || confirm(`${waiting} changes were not sent. Delete them?`)) void client.clear();
  };

  return <button onClick={clear}>Clear local data</button>;
}
