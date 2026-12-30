import { adminHeaders } from "@repo/contracts/admin";
import { adminApi, type AdminClient, createAdminClient } from "@repo/query/admin";
import type { JSX } from "react";

/** The client for one server render of the admin app. In a browser leave out `headers`: `/api` adds the key there. */
export function createServerClient(apiUrl: string, key: string): AdminClient {
  return createAdminClient({
    baseUrl: apiUrl,
    headers: (): Record<string, string> => adminHeaders(key),
    onChangeFailed: (): void => undefined,
  });
}

/** The admin calls have a constant of their own, which web and mobile never import. */
export function LockButton({ id, isLocked }: { readonly id: string; readonly isLocked: boolean }): JSX.Element {
  const lock = adminApi.lock.useMutation();
  const unlock = adminApi.unlock.useMutation();

  return (
    <button onClick={(): void => (isLocked ? unlock : lock).mutate({ params: { id } })}>{isLocked ? "Unlock" : "Lock"}</button>
  );
}

/** The overview refreshes by itself after any change to a todo, because the two resources are linked. */
export function LockedCount(): JSX.Element {
  const { data } = adminApi.overview.useQuery();

  return <p>{data?.locked ?? 0} locked</p>;
}
