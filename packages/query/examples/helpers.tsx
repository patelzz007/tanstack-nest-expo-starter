import type { Todo } from "@repo/contracts";
import { api, useApiClient, useCached, useTask } from "@repo/query";
import { type JSX, useState } from "react";

/** How many todos are loaded, without fetching any. It must return a value that stays the same, so not a new array. */
export function LoadedCount(): JSX.Element {
  const count = useCached(({ cachedOutputs, api: { todos } }): number =>
    cachedOutputs(todos.list).reduce((sum, { data }): number => sum + data.length, 0),
  );

  return <p>{count} loaded</p>;
}

/** Work that is not one call: here, one that reads every page. */
export function CountAll(): JSX.Element {
  const { api: calls } = useApiClient();
  const [result, setResult] = useState("");
  const { start, isPending } = useTask({
    run: async (): Promise<number> => {
      let count = 0;
      let cursor: string | undefined;
      do {
        const { data, meta } = await calls.todos.list.call({ query: { limit: 100, cursor } });
        count += data.length;
        cursor = meta.nextCursor ?? undefined;
      } while (cursor !== undefined);
      return count;
    },
    onSuccess: (count): void => setResult(`${count} in total`),
    onError: ({ message }): void => setResult(message),
  });

  return (
    <button disabled={isPending} onClick={start}>
      {result || "Count"}
    </button>
  );
}

/** Shows what the list already knows while the todo itself is being fetched. */
export function TodoDetail({ known }: { readonly known: Todo }): JSX.Element {
  const { data, isPlaceholderData } = api.todos.byId.useQuery({ params: { id: known.id } }, { placeholderData: known });

  return <p aria-busy={isPlaceholderData}>{data?.title}</p>;
}
