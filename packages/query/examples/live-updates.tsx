import type { Page, Todo } from "@repo/contracts";
import { api, useApiClient, useRefresh } from "@repo/query";
import type { JSX } from "react";

/** The simple way: whenever something changed, fetch again what is on screen. Many events at once cost one fetch. */
export function LiveSign(): JSX.Element {
  const refresh = useRefresh([useApiClient().api.todos]);
  const { status } = api.todos.changes.useSubscription({}, { onData: refresh });

  return <p>{status === "open" ? "Live" : "Not live"}</p>;
}

/** The fast way: write what the event says into the cache, without a request. */
export function LiveTitles(): JSX.Element {
  const { api: calls, writeServerData } = useApiClient();
  const { data } = api.todos.list.useQuery();
  api.todos.changes.useSubscription(
    {},
    {
      onData: (change): void => {
        if (change.type !== "todo.updated.v1") return;
        const { todo } = change;
        writeServerData((cache): void =>
          cache.edit(calls.todos.list, (page): Page<Todo> => ({
            ...page,
            data: page.data.map((other): Todo => (other.id === todo.id ? todo : other)),
          })),
        );
      },
    },
  );

  return <p>{data?.data.map(({ title }): string => title).join(", ")}</p>;
}
